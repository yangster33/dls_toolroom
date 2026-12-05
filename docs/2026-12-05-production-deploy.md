# 生产发布记录 · 2026-12-05

> 服务器：`root@8.137.195.0`（阿里云杭州，Ubuntu 24.04.5，nginx 1.24，2C/1.6G）
> 站点：`https://dlslab.cn`
> 结论：**已上线并全项复验通过**，回滚点齐备。

---

## 一、为什么发

线上一直是 **2026-11-06 的构建**（`index.html` 30,358 B）：缺 6 个工具
（`battery_sizing` `cable_sizing` `dc_power_cabinet` `hvac_cooling` `room_layout`
`sheet_template`）、缺标准库、缺 `llms.txt`。仓库从 11-11 之后没再推送，直到
12-05 才把分支收进 master 并推送（见 run #17–#19），同期做完 SEO/GEO P0。

## 二、发的内容

| 项 | 本地构建产物 | 线上旧版 |
| --- | --- | --- |
| 预渲染路由 | 34 条（28 工具 + `/` `/tools` `/about` `/donate` `/standards` `/404`） | 27 条 |
| 标准库 | `/standards` 已预渲染（225 KB，含 10,140 条数据的入口） | 无 |
| AI 引擎入口 | `llms.txt`（28 工具清单）+ `llms-full.txt`（125 篇 / 159k 字） | 无 |
| sitemap | 索引 + `sitemap-pages.xml`，`lastmod` 取真实 git 提交日 | 单文件、lastmod 冻结 |
| 404 | `dist/404.html`，`noindex,follow` | 无（软 404，任意路径 200） |
| 产物体积 | 341 文件 / 30.3 MB（含标准库 JSON 与文档） | 8.9 MB |

施工中标记随本次上线：机房平面图（`room_layout`）与标准库在界面上挂「施工中」，
标记集中在 `src/config/wip.ts`，验收通过后删条目即摘牌。

## 三、发布过程

```sh
# 本地
npm run build                       # exit 0：lint/type-check/1672 单测/build/预渲染/llms
tar -czf dist.tar.gz -C dist .      # 6.5 MB
scp dist.tar.gz root@8.137.195.0:/tmp/dist.tar.gz
# sha256 前 16 位两端一致：e2470ba9b2f1c2c4

# 服务器（原子替换，见 deploy/README.md 的发布流程）
TS=20261205-202557
cp -a /var/www/dlslab.cn /var/www/dlslab.cn.bak-$TS
tar -xzf /tmp/dist.tar.gz -C /var/www/dlslab.cn.new && chown -R www-data:www-data /var/www/dlslab.cn.new
mv /var/www/dlslab.cn /var/www/dlslab.cn.old-$TS
mv /var/www/dlslab.cn.new /var/www/dlslab.cn
```

回滚点：`/var/www/dlslab.cn.old-20261205-202557`（另有 `.bak-` 副本）。

## 四、nginx 的两处改动（P0 收尾）

1. 新增 `/etc/nginx/conf.d/dls_seo_types.conf`：`types { text/markdown md markdown; }`
   —— 默认 mime.types 没有 `.md`，文档此前是 `application/octet-stream`。
   注意别再写 `text/plain txt`，与 mime.types 重复会触发 duplicate extension 警告。
2. `/etc/nginx/sites-available/dls_site.conf`：
   `try_files $uri $uri/index.html /index.html` → `=404` + `error_page 404 /404.html`；
   同时为 `/standards/` 单独保留 SPA 兜底（详情页尚未构建期直出）。
   备份：`dls_site.conf.bak-20261205-202630`。

`nginx -t` 通过、`systemctl reload nginx` 后站点 active。

## 五、线上复验（全部实测）

| 路径 | 结果 |
| --- | --- |
| `/` | 200 · 35,187 B |
| `/tools` | 200 · 53,723 B |
| `/tools/coord_convert` | 200 · 41,056 B · `EPSG`×2 `proj4`×4（法术器已进 HTML） |
| `/tools/room_layout` | 200 · 71,527 B · 「施工中」×2 |
| `/standards` | 200 · 225,079 B（预渲染，可抓取） |
| `/standards/abc123def` | 200（SPA 兜底仍在，旧链接不断） |
| `/donate` `/about` | 200 |
| `/llms.txt` | 200 · `text/plain` · 6,476 B |
| `/llms-full.txt` | 200 · `text/plain` · 313,040 B |
| `/sitemap.xml` | 200 · 索引（232 B）→ `/sitemap-pages.xml` 5,641 B / 33 urls |
| `/robots.txt` | 200 · `Disallow: /api/` + 5 个 AI 引擎 UA 段 |
| `/docs/coord_convert/tech.md` | 200 · **`text/markdown`**（原 octet-stream） |
| `/no-such-page-xyz` | **404** · 23,501 B · 含 `noindex,follow`、标题「页面未找到」 |
| `/.env` | 000（`return 444` 直接断开） |
| `/api/` | 404 由 Django 应答（`x-frame-options: DENY`），反代完好 |
| `http://dlslab.cn/tools` | 301 → `https://dlslab.cn/tools` |

nginx error.log 只有外部扫描器打 `/.well-known/acme-challenge/__resolve-check` 的噪音，
与本次改动无关。

## 六、遗留

- 标准库详情页未做构建期直出（plan 的 P2），`/standards/{hash}` 仍靠前端渲染；
  这也是 `/standards/` 必须保留 SPA 兜底的原因。
- 仓库里 `deploy/nginx/*` 已按服务器真实配置反向同步，此后以仓库为改动起点、
  再推回服务器，避免两边漂移。
