<template>
  <div class="sheet-page">
    <header class="page-head">
      <div class="page-title">
        <p class="eyebrow">
          <PhFrameCorners weight="fill" aria-hidden="true" />
          SHEET TEMPLATE / GB
        </p>
        <h1>{{ toolConfig?.name || '图框图签生成' }}</h1>
        <p class="page-desc">
          A0~A5 与 A3+1 / A3+1/2 加长横版、国标风格图框、交互式图签设计；支持 JSON 与 DXF 导出。
        </p>
      </div>
      <div class="page-actions">
        <button
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="!history.length"
          @click="undo"
        >
          <PhArrowCounterClockwise aria-hidden="true" />
          撤销
        </button>
        <button type="button" class="btn btn-sm btn-ghost" :disabled="!future.length" @click="redo">
          <PhArrowClockwise aria-hidden="true" />
          重做
        </button>
        <button type="button" class="btn btn-sm btn-ghost" @click="reset">
          <PhArrowUpRight aria-hidden="true" />
          重置
        </button>
        <button type="button" class="btn btn-sm btn-primary" @click="exportJson">
          <PhFileCode aria-hidden="true" />
          导出 JSON
        </button>
      </div>
    </header>

    <div class="notice">
      <PhInfo weight="fill" aria-hidden="true" />
      <p>
        图幅参考 <span class="readout">GB/T 14689-2008</span>，标题栏参考
        <span class="readout">GB/T 10609.1-2008</span>，字高参考
        <span class="readout">GB/T 14691-1993</span>。内置模板为常用 GB 风格，单元格可自由调整。
      </p>
    </div>

    <div v-if="draftNotice" class="draft-notice">
      <PhWarning weight="fill" aria-hidden="true" />
      <p>
        检测到上次本地草稿有 {{ draftNotice.errors }} 个错误 / {{ draftNotice.warnings }} 个警告，
        已载入默认模板。可以恢复草稿后继续修复。
      </p>
      <button type="button" class="btn btn-xs" @click="restoreDraft">恢复草稿</button>
      <button type="button" class="btn btn-xs btn-ghost" @click="dismissDraft">忽略</button>
    </div>

    <div class="workbench">
      <main class="canvas-panel">
        <div class="editor-tabs">
          <button
            type="button"
            :class="{ active: centerTab === 'grid' }"
            @click="setCenterTab('grid')"
          >
            图签编辑
          </button>
          <button
            type="button"
            :class="{ active: centerTab === 'preview' }"
            @click="setCenterTab('preview')"
          >
            图纸预览
          </button>
          <span class="editor-tabs-hint">{{
            centerTab === 'preview' ? '图纸预览 · 图框只读' : '图签编辑 · 行列轨道'
          }}</span>
        </div>

        <div v-if="centerTab === 'preview'" class="canvas-toolbar">
          <span class="canvas-status"
            >{{ paperLabel }} · {{ titleBlockCells.length }} 个单元格</span
          >
          <span class="toolbar-spacer"></span>
          <label class="check compact">
            <input :checked="showGrid" type="checkbox" @change="onGridToggle" />
            网格
          </label>
          <button type="button" class="mini-btn" title="缩小" @click="adjustZoom(-0.1)">−</button>
          <span class="zoom-label">{{ zoomLabel }}</span>
          <button type="button" class="mini-btn" title="放大" @click="adjustZoom(0.1)">+</button>
          <button
            type="button"
            class="mini-btn"
            :class="{ active: fitMode }"
            title="整张图纸适应窗口"
            @click="fitToWindow"
          >
            适应
          </button>
          <button type="button" class="mini-btn" @click="focusTitleBlock">聚焦图签</button>
        </div>

        <div v-if="centerTab === 'grid'" class="grid-tab">
          <TitleBlockGridEditor
            :template="doc.template"
            :selected-cell-id="selectedCellId"
            @select-cell="onSelectCell"
            @select-cells="selectCells"
            @begin-edit="onBeginEdit"
            @end-edit="onEndEdit"
            @insert-row="gridInsertRow"
            @delete-row="gridDeleteRow"
            @insert-column="gridInsertColumn"
            @delete-column="gridDeleteColumn"
            @merge="gridMerge"
            @split="gridSplit"
            @resize-column="gridResizeColumn"
            @resize-row="gridResizeRow"
            @equalize-columns="gridEqualizeColumns"
            @equalize-rows="gridEqualizeRows"
            @auto-fit="gridAutoFit"
            @normalize="gridNormalize"
            @add-cell-at="gridAddCellAt"
            @update-cell-text="gridUpdateCellText"
          />
        </div>

        <div
          v-else
          ref="canvasScrollRef"
          class="canvas-scroll"
          :class="{ 'is-fit': fitMode, 'is-panning': isPanning }"
          @wheel.prevent="onCanvasWheel"
          @pointerdown.capture="onCanvasPanStart"
        >
          <SheetCanvas
            :template="doc.template"
            :selected-cell-id="selectedCellId"
            :zoom="zoom"
            :fit="fitMode"
            :show-grid="viewState.showGrid"
            :view-state="viewState"
            @select-cell="onSelectCell"
            @toggle-group="toggleView"
          />
        </div>

        <div class="canvas-footer">
          <span v-if="centerTab === 'grid'"
            >在表格中选中单元格；用工具栏增删行列、合并拆分、自动对齐。</span
          >
          <span v-else>图纸预览只读展示；修改图签请回到“图签编辑”。</span>
          <span :class="['issue-badge', errorCount ? 'error' : warningCount ? 'warning' : 'ok']">
            {{ errorCount }} 错误 / {{ warningCount }} 警告
          </span>
        </div>
      </main>

      <aside class="panel inspector">
        <p class="scope-note">
          {{
            centerTab === 'preview'
              ? '图纸预览：这里只显示图幅、边距与图框设置；修改图签请切到“图签编辑”。'
              : '图签编辑：这里只显示图签与单元格设置；图幅和边距请切到“图纸预览”。'
          }}
        </p>

        <section v-if="showCellPanel" class="panel-section">
          <div class="panel-head">
            <h2>单元格</h2>
            <span class="panel-head-actions">
              <span v-if="editCell" class="panel-hint">{{ selectedCellPosition }}</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.cell"
                aria-controls="sheet-group-cell"
                :aria-label="groupOpen.cell ? '收起单元格' : '展开单元格'"
                @click="toggleGroup('cell')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.cell }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.cell" id="sheet-group-cell">
            <template v-if="editCell">
              <p v-if="isMultiSelection" class="multi-note">
                已选 {{ selectedCells.length }} 个单元格；修改样式会应用到全部。
              </p>
              <label v-else class="field">
                <span>文字</span>
                <input
                  :value="contentText"
                  type="text"
                  :placeholder="contentPreset ? `预设：${contentPreset}` : '填写单元格文字'"
                  @input="setContentText"
                  @focus="onBeginEdit"
                  @blur="onEndEdit"
                />
              </label>
              <div v-if="!isMultiSelection && contentPreset" class="preset-row">
                <span>预设文字：{{ contentPreset }}</span>
                <button
                  v-if="editCell.text !== undefined"
                  type="button"
                  class="mini-btn"
                  @click="resetContentText"
                >
                  恢复预设
                </button>
              </div>
              <p class="hint">
                {{
                  isMultiSelection
                    ? '多选只修改样式；文字请单选编辑。'
                    : editCell.text !== undefined && contentPreset
                      ? '输入内容覆盖预设，清空后恢复预设。'
                      : contentPreset
                        ? '这是模板自带的预设文字，可直接修改。'
                        : '填写当前单元格的文字。'
                }}
              </p>

              <div class="style-grid">
                <label class="field">
                  <span>字体</span>
                  <select :value="cellFontFamily" @change="setCellFontFamily">
                    <option value="">跟随模板</option>
                    <option v-for="preset in fontPresets" :key="preset.value" :value="preset.value">
                      {{ preset.label }}
                    </option>
                  </select>
                </label>
                <label class="field">
                  <span>字号</span>
                  <input
                    :value="cellFontSize"
                    type="number"
                    min="1"
                    max="40"
                    step="0.1"
                    placeholder="跟随样式"
                    @change="setCellFontSize"
                  />
                </label>
                <label class="field">
                  <span>加粗</span>
                  <select :value="cellBold" @change="setCellBold">
                    <option value="">跟随样式</option>
                    <option value="1">加粗</option>
                    <option value="0">常规</option>
                  </select>
                </label>
                <label class="field">
                  <span>文字样式</span>
                  <select :value="editCell.textStyle || 'body'" @change="setCellTextStyle">
                    <option v-for="key in textStyleKeys" :key="key" :value="key">{{ key }}</option>
                  </select>
                </label>
              </div>
              <button type="button" class="btn btn-sm btn-ghost wide" @click="snapSelectedFontSize">
                字号吸附到标准系列
              </button>

              <div class="field">
                <span>水平对齐</span>
                <div class="segmented three" role="group" aria-label="水平对齐">
                  <button
                    v-for="align in alignOptions"
                    :key="align.value"
                    type="button"
                    :class="{ active: (editCell.align || 'center') === align.value }"
                    @click="setCellAlign(align.value)"
                  >
                    {{ align.label }}
                  </button>
                </div>
              </div>
              <div class="field">
                <span>垂直对齐</span>
                <div class="segmented three" role="group" aria-label="垂直对齐">
                  <button
                    v-for="align in valignOptions"
                    :key="align.value"
                    type="button"
                    :class="{ active: cellValign === align.value }"
                    @click="setCellValign(align.value)"
                  >
                    {{ align.label }}
                  </button>
                </div>
              </div>
              <label class="check">
                <input type="checkbox" :checked="cellBorder" @change="setCellBorder" />
                显示边框
              </label>
              <div class="cell-actions">
                <button type="button" class="btn btn-sm btn-ghost" @click="duplicateCell">
                  <PhCopy aria-hidden="true" />
                  复制
                </button>
                <button type="button" class="btn btn-sm btn-ghost" @click="deleteCell">
                  <PhTrash aria-hidden="true" />
                  删除
                </button>
              </div>
            </template>
            <template v-else>
              <p class="hint">在表格中点击一个单元格，或添加新单元格。</p>
              <button type="button" class="btn btn-sm btn-primary wide" @click="addCell">
                <PhPlus aria-hidden="true" />
                在空位添加单元格
              </button>
            </template>
          </div>
        </section>

        <section v-if="showFrameSettings" class="panel-section">
          <div class="panel-head">
            <h2>图幅</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">{{ paperLabel }}</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.paper"
                aria-controls="sheet-group-paper"
                :aria-label="groupOpen.paper ? '收起图幅' : '展开图幅'"
                @click="toggleGroup('paper')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.paper }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.paper" id="sheet-group-paper">
            <div class="segmented eight" role="group" aria-label="图幅">
              <button
                v-for="size in paperSizes"
                :key="size"
                type="button"
                :class="{ active: doc.template.paper.size === size }"
                @click="setPaper(size)"
              >
                {{ size }}
              </button>
            </div>
            <div class="segmented" role="group" aria-label="方向">
              <button
                type="button"
                :class="{ active: doc.template.paper.orientation === 'landscape' }"
                @click="setOrientation('landscape')"
              >
                横版
              </button>
              <button
                type="button"
                :class="{ active: doc.template.paper.orientation === 'portrait' }"
                :disabled="paperOrientationLocked"
                :title="paperOrientationLocked ? 'A3+1 / A3+1/2 只有横版' : ''"
                @click="setOrientation('portrait')"
              >
                竖版
              </button>
            </div>
            <p v-if="paperOrientationLocked" class="hint">
              A3+1 / A3+1/2 为工程加长横版，不提供竖版。
            </p>
          </div>
        </section>

        <section v-if="showFrameSettings" class="panel-section">
          <div class="panel-head">
            <h2>边距 / 图框</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">mm</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.margin"
                aria-controls="sheet-group-margin"
                :aria-label="groupOpen.margin ? '收起边距图框' : '展开边距图框'"
                @click="toggleGroup('margin')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.margin }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.margin" id="sheet-group-margin">
            <div class="field-grid two">
              <label class="field">
                <span>装订边</span>
                <input
                  :value="doc.template.margins.binding"
                  type="number"
                  min="0"
                  step="1"
                  @change="onMargin('binding', $event)"
                />
              </label>
              <label class="field">
                <span>上</span>
                <input
                  :value="doc.template.margins.top"
                  type="number"
                  min="0"
                  step="1"
                  @change="onMargin('top', $event)"
                />
              </label>
              <label class="field">
                <span>下</span>
                <input
                  :value="doc.template.margins.bottom"
                  type="number"
                  min="0"
                  step="1"
                  @change="onMargin('bottom', $event)"
                />
              </label>
              <label class="field">
                <span>左</span>
                <input
                  :value="doc.template.margins.left"
                  type="number"
                  min="0"
                  step="1"
                  @change="onMargin('left', $event)"
                />
              </label>
              <label class="field">
                <span>右</span>
                <input
                  :value="doc.template.margins.right"
                  type="number"
                  min="0"
                  step="1"
                  @change="onMargin('right', $event)"
                />
              </label>
              <label class="field">
                <span>图框线宽</span>
                <input
                  :value="doc.template.frame.lineWidth"
                  type="number"
                  min="0.1"
                  step="0.1"
                  @change="onFrameNumber('lineWidth', $event)"
                />
              </label>
            </div>
            <div class="segmented" role="group" aria-label="装订边">
              <button
                type="button"
                :class="{ active: doc.template.bindingEdge === 'left' }"
                @click="setBindingEdge('left')"
              >
                左侧装订
              </button>
              <button
                type="button"
                :class="{ active: doc.template.bindingEdge === 'right' }"
                @click="setBindingEdge('right')"
              >
                右侧装订
              </button>
            </div>
            <div class="check-row">
              <label class="check">
                <input
                  :checked="doc.template.frame.centeringMarks"
                  type="checkbox"
                  @change="onFrameFlag('centeringMarks', $event)"
                />
                对中符号
              </label>
              <label class="check">
                <input
                  :checked="doc.template.frame.zoneMarking"
                  type="checkbox"
                  @change="onFrameFlag('zoneMarking', $event)"
                />
                分区标记
              </label>
            </div>
            <button type="button" class="btn btn-sm btn-ghost wide" @click="applyBindingMargins">
              按装订边重算边距
            </button>
          </div>
        </section>

        <section v-if="showFrameSettings" class="panel-section">
          <div class="panel-head">
            <h2>字体 / 分区字高</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">图框</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.zoneFonts"
                aria-controls="sheet-group-zone-fonts"
                :aria-label="groupOpen.zoneFonts ? '收起分区字高' : '展开分区字高'"
                @click="toggleGroup('zoneFonts')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.zoneFonts }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.zoneFonts" id="sheet-group-zone-fonts">
            <label class="field">
              <span>字体</span>
              <select :value="fontPreset" @change="setFontPreset">
                <option v-for="preset in fontPresets" :key="preset.value" :value="preset.value">
                  {{ preset.label }}
                </option>
                <option value="custom">自定义…</option>
              </select>
            </label>
            <label v-if="fontPreset === 'custom'" class="field">
              <span>font-family</span>
              <input
                :value="doc.template.styles.fontFamily"
                type="text"
                placeholder="如：'Microsoft YaHei', sans-serif"
                @change="onFontFamily($event)"
              />
            </label>
            <div class="font-rows">
              <div v-for="row in zoneFontRows" :key="row.key" class="font-row">
                <span>{{ row.label }}</span>
                <input
                  :value="row.style.fontSize"
                  type="number"
                  min="1"
                  max="30"
                  step="0.1"
                  @change="onTextStyleSize(row.key, $event)"
                />
                <label class="font-bold" :title="`${row.label}是否加粗`">
                  <input
                    :checked="row.style.bold"
                    type="checkbox"
                    @change="onTextStyleBold(row.key, $event)"
                  />
                  粗
                </label>
                <button
                  type="button"
                  class="mini-btn"
                  title="吸附到标准字高"
                  @click="snapFont(row.key)"
                >
                  吸附
                </button>
              </div>
            </div>
            <button
              type="button"
              class="btn btn-sm btn-ghost wide"
              @click="applyRecommendedZoneFont"
            >
              按图幅推荐分区字高
            </button>
            <p class="hint">
              分区编号使用 label 字高；字体族与图签共用，改这里会同时影响图签文字。
            </p>
          </div>
        </section>

        <section v-if="showTitleSettings" class="panel-section">
          <div class="panel-head">
            <h2>字体 / 字高</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">图签</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.fonts"
                aria-controls="sheet-group-fonts"
                :aria-label="groupOpen.fonts ? '收起图签字体' : '展开图签字体'"
                @click="toggleGroup('fonts')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.fonts }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.fonts" id="sheet-group-fonts">
            <label class="field">
              <span>字体</span>
              <select :value="fontPreset" @change="setFontPreset">
                <option v-for="preset in fontPresets" :key="preset.value" :value="preset.value">
                  {{ preset.label }}
                </option>
                <option value="custom">自定义…</option>
              </select>
            </label>
            <label v-if="fontPreset === 'custom'" class="field">
              <span>font-family</span>
              <input
                :value="doc.template.styles.fontFamily"
                type="text"
                placeholder="如：'Microsoft YaHei', sans-serif"
                @change="onFontFamily($event)"
              />
            </label>
            <div class="font-rows">
              <div v-for="row in fontRows" :key="row.key" class="font-row">
                <span>{{ row.label }}</span>
                <input
                  :value="row.style.fontSize"
                  type="number"
                  min="1"
                  max="30"
                  step="0.1"
                  @change="onTextStyleSize(row.key, $event)"
                />
                <label class="font-bold" :title="`${row.label}是否加粗`">
                  <input
                    :checked="row.style.bold"
                    type="checkbox"
                    @change="onTextStyleBold(row.key, $event)"
                  />
                  粗
                </label>
                <button
                  type="button"
                  class="mini-btn"
                  title="吸附到标准字高"
                  @click="snapFont(row.key)"
                >
                  吸附
                </button>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-ghost wide" @click="applyRecommendedFonts">
              按图幅推荐
            </button>
            <p class="hint">
              标准系列：1.8 / 2.5 / 3.5 / 5 / 7 / 10 / 14 / 20
              mm；逐格样式在右侧“单元格”里覆盖模板，分区编号字高在图框预览里调。
            </p>
          </div>
        </section>

        <section v-if="showTitleSettings" class="panel-section">
          <div class="panel-head">
            <h2>图签</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">{{ titleBlockCells.length }} 单元格</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.titleBlock"
                aria-controls="sheet-group-title-block"
                :aria-label="groupOpen.titleBlock ? '收起图签模板' : '展开图签模板'"
                @click="toggleGroup('titleBlock')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.titleBlock }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.titleBlock" id="sheet-group-title-block">
            <div class="segmented four" role="group" aria-label="图签模板">
              <button
                type="button"
                :class="{ active: activeTemplateKind === 'gb' }"
                @click="setTemplateKind('gb')"
              >
                GB 风格
              </button>
              <button
                type="button"
                :class="{ active: activeTemplateKind === 'simple' }"
                @click="setTemplateKind('simple')"
              >
                简洁
              </button>
              <button
                type="button"
                :class="{ active: activeTemplateKind === 'minimal' }"
                @click="setTemplateKind('minimal')"
              >
                极简
              </button>
              <span
                class="segmented-state"
                :class="{ active: activeTemplateKind === 'custom' }"
                title="修改图签结构、文字或样式后自动切换"
                >自定义</span
              >
            </div>
            <p class="hint">
              GB
              风格包含更改区、签字区、材料/比例区等标准分区，因此会有跨行/跨列单元格；需要更少合并时可选“简洁”或“极简”。改动图签后会自动切到“自定义”。
            </p>
            <div class="field-grid two">
              <label class="field">
                <span>宽</span>
                <input
                  :value="doc.template.titleBlock.width"
                  type="number"
                  min="40"
                  step="1"
                  @change="onTitleBlockWidth($event)"
                />
              </label>
              <label class="field">
                <span>高</span>
                <input
                  :value="doc.template.titleBlock.height"
                  type="number"
                  min="20"
                  step="1"
                  @change="onTitleBlockHeight($event)"
                />
              </label>
            </div>
            <label class="field">
              <span>位置</span>
              <select
                :value="doc.template.titleBlock.position"
                @change="onTitleBlockPosition($event)"
              >
                <option value="bottom-right">右下</option>
                <option value="bottom-left">左下</option>
                <option value="top-right">右上</option>
                <option value="top-left">左上</option>
              </select>
            </label>
          </div>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>显示</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">元素级开关</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.view"
                aria-controls="sheet-group-view"
                :aria-label="groupOpen.view ? '收起显示' : '展开显示'"
                @click="toggleGroup('view')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.view }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.view" id="sheet-group-view">
            <div class="view-actions">
              <button type="button" class="mini-btn" @click="setAllView(true)">全部显示</button>
              <button type="button" class="mini-btn" @click="setAllView(false)">全部隐藏</button>
            </div>
            <div v-for="group in viewTree" :key="group.id" class="view-group">
              <div class="view-group-head">
                <span>{{ group.label }}</span>
                <span class="view-group-state" :class="viewGroupState(group)">{{
                  viewGroupStateLabel(group)
                }}</span>
                <button type="button" class="mini-btn" @click="toggleParent(group, true)">
                  全显
                </button>
                <button type="button" class="mini-btn" @click="toggleParent(group, false)">
                  全隐
                </button>
              </div>
              <label v-for="child in group.children" :key="child.id" class="view-item">
                <input
                  type="checkbox"
                  :checked="isViewVisible(child.id)"
                  @change="onViewCheck(child.id, $event)"
                />
                <span>{{ child.label }}</span>
                <span v-if="child.description" class="view-desc">{{ child.description }}</span>
              </label>
            </div>
          </div>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>校验</h2>
            <span class="panel-hint">{{ issues.length }} 项</span>
          </div>
          <div v-if="!issues.length" class="ok-box">
            <PhCheckCircle weight="fill" aria-hidden="true" />
            结构、边距、字高、文字溢出检查通过
          </div>
          <ul v-else class="issue-list">
            <li
              v-for="(issue, index) in issues"
              :key="index"
              :class="issue.severity"
              @click="issue.cellId && onSelectCell(issue.cellId)"
            >
              <PhWarning v-if="issue.severity !== 'info'" weight="fill" aria-hidden="true" />
              <PhInfo v-else weight="fill" aria-hidden="true" />
              <span>{{ issue.message }}</span>
            </li>
          </ul>
        </section>

        <section class="panel-section">
          <div class="panel-head">
            <h2>导出</h2>
            <span class="panel-head-actions">
              <span class="panel-hint">纯浏览器</span>
              <button
                type="button"
                class="panel-toggle"
                :aria-expanded="groupOpen.export"
                aria-controls="sheet-group-export"
                :aria-label="groupOpen.export ? '收起导出' : '展开导出'"
                @click="toggleGroup('export')"
              >
                <PhCaretDown
                  class="panel-toggle-icon"
                  :class="{ 'is-open': groupOpen.export }"
                  aria-hidden="true"
                />
              </button>
            </span>
          </div>
          <div v-show="groupOpen.export" id="sheet-group-export">
            <div class="export-grid">
              <button type="button" class="btn btn-sm span-two" @click="triggerImport">
                <PhUploadSimple aria-hidden="true" />
                导入 JSON
              </button>
              <button type="button" class="btn btn-sm" @click="exportJson">
                <PhFileCode aria-hidden="true" />
                JSON
              </button>
              <button type="button" class="btn btn-sm btn-primary" @click="exportDxf">
                <PhBlueprint aria-hidden="true" />
                DXF
              </button>
            </div>
            <p class="hint">
              DXF 为 R2007+ ASCII / UTF-8，建议用 AutoCAD、LibreCAD 或 TrueView 打开。
            </p>
            <div class="dxf-settings">
              <label class="check compact">
                <input v-model="dxfCalibrate" type="checkbox" />
                按预览视觉校准 DXF 字高
              </label>
              <label class="field compact-field">
                <span>字高倍率</span>
                <input v-model.number="dxfTextScale" type="number" min="0.5" max="2" step="0.05" />
              </label>
              <p class="hint">
                CAD 的 TEXT 字高按大写字母高度解释；默认按 0.69 换算，使 DXF
                与预览的视觉字高一致。仍不一致时可微调倍率。
              </p>
            </div>

            <div class="batch-export">
              <div class="batch-head">
                <span>多图幅导出</span>
                <span class="panel-hint">{{ batchJobCount }} 个图幅</span>
              </div>
              <table class="batch-table">
                <thead>
                  <tr>
                    <th>图幅</th>
                    <th>横版</th>
                    <th>竖版</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in batchPaperRows" :key="row.size">
                    <td>{{ row.size }}</td>
                    <td>
                      <input v-model="batchSelection[row.size].landscape" type="checkbox" />
                    </td>
                    <td>
                      <input
                        v-model="batchSelection[row.size].portrait"
                        type="checkbox"
                        :disabled="row.landscapeOnly"
                        :title="row.landscapeOnly ? 'A3+1 / A3+1/2 只有横版' : '竖版'"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
              <div class="batch-toolbar">
                <button type="button" class="mini-btn" @click="selectAllBatch('landscape')">
                  全选横版
                </button>
                <button type="button" class="mini-btn" @click="selectAllBatch('portrait')">
                  全选竖版
                </button>
                <button type="button" class="mini-btn" @click="clearBatch">清空</button>
              </div>
              <label class="field compact-field">
                <span>输出</span>
                <select v-model="batchOutputMode">
                  <option value="single">单个 DXF（并排）</option>
                  <option value="zip">ZIP（每图幅一个 DXF）</option>
                </select>
              </label>
              <button
                type="button"
                class="btn btn-sm btn-primary wide"
                :disabled="!batchJobCount"
                @click="exportBatch"
              >
                导出 {{ batchJobCount }} 个图幅
              </button>
              <p v-if="batchScaleNotes.length" class="hint">{{ batchScaleNotes.join('；') }}</p>
            </div>
          </div>
        </section>
      </aside>
    </div>

    <div v-if="status" class="status-toast">{{ status }}</div>
    <input
      ref="fileInputRef"
      type="file"
      accept=".json,application/json"
      class="hidden-file"
      @change="onImportFile"
    />
  </div>
</template>

<script setup lang="ts">
import {
  PhArrowClockwise,
  PhArrowCounterClockwise,
  PhArrowUpRight,
  PhBlueprint,
  PhCaretDown,
  PhCheckCircle,
  PhCopy,
  PhFileCode,
  PhFrameCorners,
  PhInfo,
  PhPlus,
  PhTrash,
  PhUploadSimple,
  PhWarning,
} from '@phosphor-icons/vue'
import { nextTick, ref } from 'vue'
import { getToolById } from '@/tools/toolData'
import SheetCanvas from './SheetCanvas.vue'
import TitleBlockGridEditor from './TitleBlockGridEditor.vue'
import { useSheetEditor } from './useSheetEditor'

const toolConfig = getToolById('sheet_template')

// 检查器分组：当前状态的主组默认展开，其余收起，避免单栏变成超长列表
const groupOpen = ref<Record<string, boolean>>({
  cell: true,
  titleBlock: false,
  fonts: false,
  paper: true,
  margin: true,
  zoneFonts: false,
  view: false,
  export: false,
})

function toggleGroup(key: string): void {
  groupOpen.value[key] = !groupOpen.value[key]
}

const {
  status,
  doc,
  activeTemplateKind,
  selectedCellId,
  zoom,
  fitMode,
  history,
  future,
  canvasScrollRef,
  viewState,
  centerTab,
  draftNotice,
  issues,
  errorCount,
  warningCount,
  titleBlockCells,
  editCell,
  selectedCells,
  isMultiSelection,
  contentText,
  contentPreset,
  selectedCellPosition,
  cellFontFamily,
  cellFontSize,
  cellBold,
  cellValign,
  cellBorder,
  paperLabel,
  paperOrientationLocked,
  zoomLabel,
  textStyleKeys,
  fontPreset,
  viewTree,
  fontRows,
  zoneFontRows,
  showFrameSettings,
  showTitleSettings,
  showCellPanel,
  showGrid,
  onGridToggle,
  setMargin,
  setFrameNumber,
  setFrameFlag,
  setFontFamilyValue,
  setTitleBlockWidth,
  setTitleBlockHeight,
  setTitleBlockPosition,
  setTextStyleFontSize,
  setTextStyleBold,
  paperSizes,
  fontPresets,
  alignOptions,
  valignOptions,
  selectCell,
  selectCells,
  setFontPreset,
  setContentText,
  resetContentText,
  setCellFontFamily,
  setCellFontSize,
  snapSelectedFontSize,
  setCellBold,
  setCellTextStyle,
  setCellAlign,
  setCellValign,
  setCellBorder,
  setPaper,
  setOrientation,
  setBindingEdge,
  applyBindingMargins,
  applyRecommendedFonts,
  applyRecommendedZoneFont,
  snapFont,
  setTemplateKind,
  onBeginEdit,
  onEndEdit,
  undo,
  redo,
  reset,
  restoreDraft,
  dismissDraft,
  isViewVisible,
  toggleView,
  onViewCheck,
  toggleParent,
  setAllView,
  viewGroupState,
  viewGroupStateLabel,
  addCell,
  deleteCell,
  duplicateCell,
  setZoom,
  currentFitZoom,
  adjustZoom,
  fitToWindow,
  focusTitleBlock,
  gridInsertRow,
  gridDeleteRow,
  gridInsertColumn,
  gridDeleteColumn,
  gridAddCellAt,
  gridUpdateCellText,
  gridMerge,
  gridSplit,
  gridResizeColumn,
  gridResizeRow,
  gridEqualizeColumns,
  gridEqualizeRows,
  gridAutoFit,
  gridNormalize,
  setCenterTab,
  fileInputRef,
  dxfCalibrate,
  dxfTextScale,
  batchSelection,
  batchPaperRows,
  batchJobCount,
  batchScaleNotes,
  batchOutputMode,
  selectAllBatch,
  clearBatch,
  exportBatch,
  exportJson,
  exportDxf,
  triggerImport,
  onImportFile,
} = useSheetEditor()

function onSelectCell(id: string | null): void {
  selectCell(id)
}

type MarginKey = 'binding' | 'top' | 'right' | 'bottom' | 'left'
type FrameNumberKey = 'lineWidth' | 'innerOffset' | 'zoneColumns' | 'zoneRows'
type FrameFlagKey = 'centeringMarks' | 'zoneMarking'
type TitleBlockPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'

function numberFrom(event: Event): number {
  return Number((event.target as HTMLInputElement).value)
}

function onMargin(key: MarginKey, event: Event): void {
  setMargin(key, numberFrom(event))
}

function onFrameNumber(key: FrameNumberKey, event: Event): void {
  setFrameNumber(key, numberFrom(event))
}

function onFrameFlag(key: FrameFlagKey, event: Event): void {
  setFrameFlag(key, (event.target as HTMLInputElement).checked)
}

function onFontFamily(event: Event): void {
  setFontFamilyValue((event.target as HTMLInputElement).value)
}

function onTextStyleSize(key: string, event: Event): void {
  setTextStyleFontSize(key, numberFrom(event))
}

function onTextStyleBold(key: string, event: Event): void {
  setTextStyleBold(key, (event.target as HTMLInputElement).checked)
}

function onTitleBlockWidth(event: Event): void {
  setTitleBlockWidth(numberFrom(event))
}

function onTitleBlockHeight(event: Event): void {
  setTitleBlockHeight(numberFrom(event))
}

function onTitleBlockPosition(event: Event): void {
  setTitleBlockPosition((event.target as HTMLSelectElement).value as TitleBlockPosition)
}

const isPanning = ref(false)
let panState: {
  pointerId: number
  startX: number
  startY: number
  left: number
  top: number
} | null = null

function onCanvasWheel(event: WheelEvent): void {
  const element = canvasScrollRef.value
  if (!element || !event.deltaY) return
  const rect = element.getBoundingClientRect()
  const offsetX = event.clientX - rect.left
  const offsetY = event.clientY - rect.top
  const beforeWidth = Math.max(1, element.scrollWidth)
  const beforeHeight = Math.max(1, element.scrollHeight)
  const ratioX = (element.scrollLeft + offsetX) / beforeWidth
  const ratioY = (element.scrollTop + offsetY) / beforeHeight
  const base = fitMode.value ? currentFitZoom() : zoom.value
  const factor = Math.exp(-event.deltaY * 0.0015)
  setZoom(base * factor)
  nextTick(() => {
    element.scrollLeft = ratioX * element.scrollWidth - offsetX
    element.scrollTop = ratioY * element.scrollHeight - offsetY
  })
}

function onCanvasPanStart(event: PointerEvent): void {
  if (event.button !== 0) return
  const element = canvasScrollRef.value
  if (!element) return
  panState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    left: element.scrollLeft,
    top: element.scrollTop,
  }
  isPanning.value = true
  element.setPointerCapture?.(event.pointerId)
  window.addEventListener('pointermove', onCanvasPanMove)
  window.addEventListener('pointerup', onCanvasPanEnd, { once: true })
  window.addEventListener('pointercancel', onCanvasPanEnd, { once: true })
}

function onCanvasPanMove(event: PointerEvent): void {
  const element = canvasScrollRef.value
  const state = panState
  if (!element || !state) return
  const dx = event.clientX - state.startX
  const dy = event.clientY - state.startY
  if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return
  event.preventDefault()
  element.scrollLeft = state.left - dx
  element.scrollTop = state.top - dy
}

function onCanvasPanEnd(): void {
  window.removeEventListener('pointermove', onCanvasPanMove)
  window.removeEventListener('pointerup', onCanvasPanEnd)
  window.removeEventListener('pointercancel', onCanvasPanEnd)
  const element = canvasScrollRef.value
  if (element && panState) {
    try {
      element.releasePointerCapture?.(panState.pointerId)
    } catch {
      /* 指针已释放 */
    }
  }
  panState = null
  isPanning.value = false
}
</script>

<style src="./styles/sheet-page.css"></style>
<style src="./styles/sheet-controls.css"></style>
<style src="./styles/sheet-canvas.css"></style>
<style src="./styles/sheet-inspector.css"></style>
