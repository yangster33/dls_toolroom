# 部署配置

服务器：`root@8.137.195.0`（阿里云杭州，Ubuntu 24.04，nginx 1.24）。
站点根：`/var/www/dlslab.cn`。下面是 2026-12-05 从服务器**反向同步**回来的真实配置。

> ⚠️ nginx 1.24 不支持独立的 `http2 on` 指令（1.25.1+ 才有），必须写
> `listen 443 ssl http2;`。早前仓库里那份 `conf.d/dls_site.conf` 是照着计划文档
> 想象出来的（root 写成 `/var/www/dlslab`、用了 `http2 on`、漏了 `/api` 与
> certbot），照抄进服务器会让 `nginx -t` 失败或直接打挂站点，已删除。

## nginx

按服务器上的实际落点组织：

| 仓库路径 | 服务器路径 | 作用 |
| --- | --- | --- |
| `nginx/sites-available/dls_site.conf` | `/etc/nginx/sites-available/dls_site.conf` | 站点 `server{}`：TLS、certbot、`/api` 与 `/admin` 反代、静态长缓存、SPA/预渲染路由、真 404 |
| `nginx/conf.d/dls_seo_types.conf` | `/etc/nginx/conf.d/dls_seo_types.conf` | `.md` → `text/markdown`（P0；默认 mime.types 没有 md） |
| `nginx/conf.d/dls_bot_guard.conf` | `/etc/nginx/conf.d/dls_bot_guard.conf` | 爬虫 UA 判定 + 访问日志分流（`$dls_is_bot_ua` / `$dls_not_bot`） |
| `nginx/conf.d/dls_api_proxy.conf` | `/etc/nginx/conf.d/dls_api_proxy.conf` | `/api` 反代到 Django 的上游与限流 |
| `nginx/snippets/dls_proxy_common.conf` / `dls_proxy_locations.conf` | `/etc/nginx/snippets/` | 境外 API 同源反代 |
| `nginx/snippets/dls_security_headers.conf` | `/etc/nginx/snippets/` | 站点 CSP（**F1**） |

改完必须 `nginx -t && systemctl reload nginx`。

### 路由规则（软 404 归零的落地方式）

```nginx
location /standards/ {            # 标准库详情页仍是前端渲染（构建期直出在 P2）
    try_files $uri $uri/index.html /index.html;
}

location / {                      # 其余命中真实文件，命中不到就是真 404
    try_files $uri $uri/index.html =404;
}

error_page 404 /404.html;
location = /404.html { internal; add_header Cache-Control "no-store"; }
```

`/standards/{hash}` 的单独特判是必须的：详情页由前端查数据渲染，不走预渲染，
一刀切成 `=404` 会让所有已分享的标准链接断掉。

## 发布流程（静态产物）

构建 → 打包 → 上传 → 备份 → 原子替换：

```sh
# 本地
npm run build                       # lint / type-check / 单测 / build / 预渲染 / llms
tar -czf dist.tar.gz -C dist .
scp dist.tar.gz root@8.137.195.0:/tmp/

# 服务器
TS=$(date +%Y%m%d-%H%M%S)
cp -a /var/www/dlslab.cn /var/www/dlslab.cn.bak-$TS      # 副本
mkdir -p /var/www/dlslab.cn.new
tar -xzf /tmp/dist.tar.gz -C /var/www/dlslab.cn.new
chown -R www-data:www-data /var/www/dlslab.cn.new
mv /var/www/dlslab.cn     /var/www/dlslab.cn.old-$TS      # 原件留作回滚
mv /var/www/dlslab.cn.new /var/www/dlslab.cn              # 原子替换
rm -f /tmp/dist.tar.gz
```

回滚：`mv /var/www/dlslab.cn /var/www/dlslab.cn.boom && mv /var/www/dlslab.cn.old-$TS /var/www/dlslab.cn`。

### F1：CSP 与 Worker

文件解析 Worker 是从同源 `/assets/filePipeline.worker-*.js` 加载的。如果站点启用了
`Content-Security-Policy`，必须包含：

```text
worker-src 'self'
```

否则浏览器会拦截 Worker，`filePipelineClient` 会自动降级到主线程 —— 功能不坏，
但大文件导入会重新阻塞主线程，C4 的 Worker 化等于白做。

在 443 `server {}` 内引入：

```nginx
include /etc/nginx/snippets/dls_security_headers.conf;
```

`index.html` 含首屏主题脚本与 JSON-LD，因此 `script-src` 需要保留
`'unsafe-inline'`；百度统计需要放行 `https://hm.baidu.com`。
