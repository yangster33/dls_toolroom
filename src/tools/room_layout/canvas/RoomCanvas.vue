<template>
  <div
    ref="rootRef"
    class="room-canvas"
    :class="[`tool-${tool}`, { 'is-drawing': isDrawing, 'is-panning': drag?.type === 'pan' }]"
  >
    <svg
      ref="svgRef"
      class="room-svg"
      :viewBox="viewBox"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="机房平面图编辑画布"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @pointerleave="onPointerLeave"
      @wheel.prevent="onWheel"
      @dblclick="onDoubleClick"
      @contextmenu.prevent
    >
      <rect
        :x="viewRect.x"
        :y="viewRect.y"
        :width="viewRect.w"
        :height="viewRect.h"
        fill="#ffffff"
        pointer-events="none"
      />

      <g v-if="showGrid" pointer-events="none">
        <line
          v-for="x in gridXs"
          :key="`gx-${x}`"
          :x1="x"
          :y1="viewRect.y"
          :x2="x"
          :y2="viewRect.y + viewRect.h"
          :class="['grid-line', { 'grid-major': isGridMajor(x) }]"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-for="y in gridYs"
          :key="`gy-${y}`"
          :x1="viewRect.x"
          :y1="y"
          :x2="viewRect.x + viewRect.w"
          :y2="y"
          :class="['grid-line', { 'grid-major': isGridMajor(y) }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <defs>
        <mask
          id="room-wall-mask"
          maskUnits="userSpaceOnUse"
          maskContentUnits="userSpaceOnUse"
          :x="maskRect.x"
          :y="maskRect.y"
          :width="maskRect.w"
          :height="maskRect.h"
        >
          <rect
            :x="maskRect.x"
            :y="maskRect.y"
            :width="maskRect.w"
            :height="maskRect.h"
            fill="#ffffff"
          />
          <polygon
            v-for="(cutout, index) in openingCutouts"
            :key="`cutout-${index}`"
            :points="cutout"
            fill="#000000"
          />
        </mask>
      </defs>

      <g id="layer-room">
        <polygon :points="outlinePoints" class="room-fill" pointer-events="none" />
        <path
          v-if="wallBandVisible"
          :d="wallBandPath"
          class="room-wall"
          fill-rule="evenodd"
          :mask="'url(#room-wall-mask)'"
          pointer-events="none"
        />
        <polygon
          v-else
          :points="outlinePoints"
          class="room-wall-thin"
          :style="{ strokeWidth: levelWallThickness }"
          fill="none"
          pointer-events="none"
        />
        <polygon
          v-for="(hole, index) in scene.holes"
          :key="`hole-fill-${index}`"
          :points="pointsAttr(hole)"
          class="room-hole-fill"
          pointer-events="none"
        />
        <polygon
          :points="outlinePoints"
          class="room-inner-line"
          fill="none"
          pointer-events="none"
        />
        <polygon
          v-for="(hole, index) in scene.holes"
          :key="`hole-inner-${index}`"
          :points="pointsAttr(hole)"
          class="room-inner-line"
          fill="none"
          pointer-events="none"
        />
      </g>

      <g v-if="showFloor && floorRings.length" id="layer-floor" pointer-events="none">
        <path :d="floorPath" class="floor-fill" fill-rule="evenodd" data-legend="paved" />
        <path :d="floorPath" class="floor-line" fill-rule="evenodd" fill="none" />
        <polygon
          v-for="(ring, index) in floorCutRings"
          :key="`floor-cut-${index}`"
          :points="pointsAttr(ring)"
          class="floor-cut"
          data-legend="unpaved"
          :style="{ strokeDasharray: dash(10, 6) }"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="scene.acPipes.length > 0" id="layer-ac-pipes">
        <g
          v-for="pipe in scene.acPipes"
          :key="`ac-pipe-${pipe.id}`"
          :data-id="pipe.id"
          :class="['ac-pipe', { 'is-selected': isSelected(pipe.id) }]"
        >
          <!-- 命中层：透明粗线，保证细线也能点中 -->
          <polyline
            :points="pointsAttr(pipe.points)"
            class="ac-pipe-hit"
            fill="none"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            :points="pointsAttr(pipe.points)"
            class="ac-pipe-liquid"
            data-legend="pipe-liquid"
            fill="none"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            :points="pointsAttr(pipe.points)"
            class="ac-pipe-gas"
            data-legend="pipe-gas"
            fill="none"
            :style="{ strokeDasharray: dash(12, 6) }"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="pipe.points[0]!.x"
            :y="pipe.points[0]!.y - 120"
            class="ac-pipe-label"
            :style="{ fontSize: labelFontSize }"
            text-anchor="middle"
            pointer-events="none"
          >
            {{ pipe.label }} · {{ (pipe.length / 1000).toFixed(1) }}m
          </text>
        </g>
      </g>

      <g v-if="showGuides" id="layer-guides">
        <line
          v-for="guide in guides"
          :key="guide.id"
          :data-guide="guide.id"
          :data-id="guide.id"
          :x1="guide.points[0].x"
          :y1="guide.points[0].y"
          :x2="guide.points[1].x"
          :y2="guide.points[1].y"
          :class="['guide-line', { 'is-selected': isSelected(guide.id) }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g id="layer-stairs">
        <g
          v-for="stair in stairs"
          :key="stair.id"
          :data-id="stair.id"
          :class="['stair', { 'is-selected': isSelected(stair.id) }]"
        >
          <rect
            :x="stair.rect.x"
            :y="stair.rect.y"
            :width="stair.rect.w"
            :height="stair.rect.h"
            class="stair-rect"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="stair.rect.x"
            :y1="stair.rect.y"
            :x2="stair.rect.x + stair.rect.w"
            :y2="stair.rect.y + stair.rect.h"
            class="stair-line"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="stair.rect.x + stair.rect.w / 2"
            :y="stair.rect.y + stair.rect.h / 2"
            class="stair-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ stairLabel(stair) }}
          </text>
        </g>
      </g>

      <g id="layer-openings">
        <g
          v-for="opening in openings"
          :key="opening.id"
          :data-opening="opening.id"
          :data-id="opening.id"
          :class="['opening', `opening-${opening.openingKind}`]"
        >
          <OpeningSymbol
            :kind="opening.openingKind"
            :point="opening.point"
            :angle="opening.angle"
            :width="opening.width"
            :thickness="openingThickness"
            :swing="opening.swing"
            :side="opening.side"
            :sign="openingFrame(opening.point, opening.angle).sign"
            :selected="isSelected(opening.id)"
          />
          <circle :cx="opening.point.x" :cy="opening.point.y" r="160" class="opening-hit" />
        </g>
        <text
          v-for="opening in openings"
          v-show="showLabels"
          :key="`opening-label-${opening.id}`"
          :x="openingLabelPoint(opening).x"
          :y="openingLabelPoint(opening).y"
          class="opening-label"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ opening.label }}
        </text>
      </g>

      <g v-if="showDimensions" id="layer-dimensions" pointer-events="none">
        <DimensionShape
          v-for="dim in visibleWallDimensions"
          :key="dim.key"
          :dim="dim"
          tone="wall"
          :font-size="labelFontSize"
          :halo-width="labelHaloWidth"
        />
        <DimensionShape
          v-for="dim in overallDimensions"
          :key="dim.key"
          :dim="dim"
          tone="wall"
          major
          :font-size="labelFontSize * 1.1"
          :halo-width="labelHaloWidth"
        />

        <g id="scale-bar">
          <line
            :x1="scaleBar.x1"
            :y1="scaleBar.y1"
            :x2="scaleBar.x2"
            :y2="scaleBar.y1"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="scaleBar.x1"
            :y1="scaleBar.y1 - scaleBar.tickHalf"
            :x2="scaleBar.x1"
            :y2="scaleBar.y1 + scaleBar.tickHalf"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <line
            :x1="scaleBar.x2"
            :y1="scaleBar.y1 - scaleBar.tickHalf"
            :x2="scaleBar.x2"
            :y2="scaleBar.y1 + scaleBar.tickHalf"
            class="scale-line"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="scaleBar.x1"
            :y="scaleBar.y1 - scaleBar.labelGap"
            class="dim-text is-scale"
            :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
          >
            {{ scaleBar.label }}
          </text>
        </g>
      </g>

      <g v-if="measurePoints.length || measurePreview" id="layer-measure" pointer-events="none">
        <template v-if="measureGeometry">
          <line
            v-for="(ray, index) in measureGeometry.rays"
            :key="`measure-ray-${index}`"
            :x1="ray.start.x"
            :y1="ray.start.y"
            :x2="ray.end.x"
            :y2="ray.end.y"
            class="measure-line"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            v-if="measureGeometry.arc"
            :points="pointsAttr(measureGeometry.arc)"
            fill="none"
            class="measure-arc"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="measureGeometry.labelAt.x"
            :y="measureGeometry.labelAt.y"
            class="measure-text"
            :style="{ fontSize: labelFontSize * 1.15, strokeWidth: labelHaloWidth }"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ measureGeometry.label }}
          </text>
        </template>
        <template v-else-if="measurePreview">
          <line
            v-for="(ray, index) in measurePreview.rays"
            :key="`measure-prev-ray-${index}`"
            :x1="ray.start.x"
            :y1="ray.start.y"
            :x2="ray.end.x"
            :y2="ray.end.y"
            class="measure-line is-preview"
            vector-effect="non-scaling-stroke"
          />
          <polyline
            v-if="measurePreview.arc"
            :points="pointsAttr(measurePreview.arc)"
            fill="none"
            class="measure-arc is-preview"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="measurePreview.labelAt.x"
            :y="measurePreview.labelAt.y"
            class="measure-text is-preview"
            :style="{ fontSize: labelFontSize * 1.1, strokeWidth: labelHaloWidth }"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ measurePreview.label }}
          </text>
        </template>
        <circle
          v-for="(point, index) in measurePoints"
          :key="`measure-point-${index}`"
          :cx="point.x"
          :cy="point.y"
          :r="screen.px(3.5)"
          class="measure-point"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="showAngles" id="layer-angles" pointer-events="none">
        <polyline
          v-for="arc in angleArcs"
          :key="arc.key"
          :points="arc.points"
          fill="none"
          class="angle-arc"
          vector-effect="non-scaling-stroke"
        />
        <text
          v-for="item in angleLabels"
          :key="item.key"
          :x="item.text.x"
          :y="item.text.y"
          :transform="item.transform"
          class="angle-text"
          :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ item.label }}
        </text>
      </g>

      <g v-if="distanceDimensions.length" id="layer-distances" pointer-events="none">
        <DimensionShape
          v-for="dim in distanceDimensions"
          :key="dim.key"
          :dim="dim"
          tone="distance"
          :font-size="labelFontSize"
          :halo-width="labelHaloWidth"
        />
      </g>

      <g v-if="snapMarker" id="layer-snap" pointer-events="none">
        <rect
          :x="snapMarker.x - 60"
          :y="snapMarker.y - 60"
          width="120"
          height="120"
          class="snap-box"
          vector-effect="non-scaling-stroke"
        />
        <text
          :x="snapMarker.x + 90"
          :y="snapMarker.y - 90"
          class="snap-label"
          dominant-baseline="middle"
        >
          {{ snapKindLabel }}
        </text>
      </g>

      <g v-if="typedLength && hoverPoint" class="typed-length" pointer-events="none">
        <text :x="hoverPoint.x + 120" :y="hoverPoint.y - 40">{{ typedLength }} mm · 回车落点</text>
      </g>

      <g v-if="bubble" class="item-bubble" pointer-events="none">
        <text :x="bubble.x" :y="bubble.y - 90">{{ bubble.text }}</text>
      </g>

      <g id="layer-keepouts">
        <g
          v-for="item in keepouts"
          :key="item.id"
          :data-id="item.id"
          :class="['keepout', { 'is-selected': isSelected(item.id) }]"
        >
          <rect
            :x="item.rect.x"
            :y="item.rect.y"
            :width="item.rect.w"
            :height="item.rect.h"
            class="keepout-rect"
            :style="{ strokeDasharray: dash(6, 4) }"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y + item.rect.h / 2"
            class="equipment-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.label }}
          </text>
        </g>
      </g>

      <g v-if="showRows" id="layer-rows">
        <g
          v-for="row in scene.rows"
          :key="row.id"
          :data-id="row.id"
          :transform="rowTransform(row)"
          :class="[
            'row-band',
            {
              'is-selected': isSelected(row.id),
              'is-stale': stale && row.origin === 'auto',
              'is-dragging': drag?.type === 'item' && drag.id === row.id,
            },
          ]"
        >
          <rect
            :x="row.x"
            :y="row.y"
            :width="row.length"
            :height="row.depth"
            class="row-rect"
            :style="{ strokeDasharray: dash(5, 4) }"
            vector-effect="non-scaling-stroke"
          />
          <rect
            v-for="slot in row.slots"
            :key="slot.key"
            :x="slot.rect.x"
            :y="slot.rect.y"
            :width="slot.rect.w"
            :height="slot.rect.h"
            :class="['slot', `slot-${slot.state}`]"
            vector-effect="non-scaling-stroke"
          />
          <text v-if="showLabels" :x="row.x + 30" :y="row.y - 90" class="row-label">
            {{ row.label }}
          </text>
        </g>
      </g>

      <g id="layer-columns">
        <rect
          v-for="item in columns"
          :key="item.id"
          :data-id="item.id"
          :x="item.rect.x"
          :y="item.rect.y"
          :width="item.rect.w"
          :height="item.rect.h"
          :class="['column-rect', { 'is-selected': isSelected(item.id) }]"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="showEquipment" id="layer-equipment">
        <g
          v-for="item in visibleEquipment"
          :key="item.id"
          :data-id="item.id"
          :data-legend="legendKeyOf(item)"
          :transform="equipmentTransform(item)"
          :class="[
            'equipment',
            `equipment-${item.kind}`,
            {
              'is-locked': item.locked,
              'is-selected': isSelected(item.id),
              'is-changed': changedIds.includes(item.id),
              'is-outside': outsideIds.has(item.id),
              'is-stale': stale && item.origin === 'auto',
              'is-dragging': drag?.type === 'item' && drag.id === item.id,
            },
          ]"
        >
          <rect
            :x="item.rect.x"
            :y="item.rect.y"
            :width="item.rect.w"
            :height="item.rect.h"
            :fill="equipmentColor(item.kind, item.props?.family)"
            class="equipment-rect"
            vector-effect="non-scaling-stroke"
          />
          <text
            v-if="showLabels"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y + item.rect.h / 2"
            class="equipment-label"
            text-anchor="middle"
            dominant-baseline="middle"
          >
            {{ item.label }}
          </text>
          <text
            v-if="false"
            :x="item.rect.x + item.rect.w / 2"
            :y="item.rect.y - 80"
            class="equipment-label"
            text-anchor="middle"
          >
            {{ item.label }}
          </text>
          <circle
            v-if="item.locked"
            :cx="item.rect.x + item.rect.w - 70"
            :cy="item.rect.y + 70"
            r="45"
            class="lock-dot"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="showTrays" id="layer-trays">
        <g
          v-for="tray in scene.trays"
          :key="tray.id"
          :data-id="tray.id"
          :class="[
            'tray',
            `tray-${tray.role}`,
            {
              'is-selected': isSelected(tray.id),
              'is-stale': stale && tray.origin === 'auto',
              'is-outside': outsideIds.has(tray.id),
            },
          ]"
        >
          <polyline
            :points="pointsAttr(tray.points)"
            fill="none"
            :stroke-width="tray.width"
            stroke-linecap="square"
            stroke-linejoin="round"
            class="tray-line"
          />
          <circle
            v-for="(point, index) in tray.points"
            v-show="props.selection === tray.id"
            :key="`${tray.id}-point-${index}`"
            :data-tray-point="tray.id"
            :data-tray-index="index"
            :cx="point.x"
            :cy="point.y"
            r="80"
            class="handle tray-handle"
            vector-effect="non-scaling-stroke"
          />
        </g>
      </g>

      <g v-if="showCables" id="layer-cables" opacity="0.55" pointer-events="none">
        <polyline
          v-for="cable in scene.cables"
          :key="cable.id"
          :points="pointsAttr(cable.points)"
          fill="none"
          :stroke="cableColor(cable.kind)"
          stroke-width="24"
          stroke-linejoin="round"
        />
      </g>

      <g v-if="previewOutline" id="layer-preview" pointer-events="none">
        <polygon
          :points="pointsAttr(previewOutline)"
          class="preview-outline"
          :style="{ strokeDasharray: dash(8, 5) }"
          vector-effect="non-scaling-stroke"
        />
        <DimensionShape
          v-for="dim in previewDims"
          :key="dim.key"
          :dim="dim"
          tone="preview"
          :font-size="labelFontSize"
          :halo-width="labelHaloWidth"
        />
        <circle
          v-if="previewVertex"
          :cx="previewVertex.x"
          :cy="previewVertex.y"
          :r="vertexHitRadius"
          class="preview-handle"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="ghostRect" id="layer-ghost-rect" pointer-events="none">
        <g :transform="ghostRectTransform">
          <rect
            :x="ghostRect.rect.x"
            :y="ghostRect.rect.y"
            :width="ghostRect.rect.w"
            :height="ghostRect.rect.h"
            class="preview-rect"
            :style="{ strokeDasharray: dash(8, 5) }"
            vector-effect="non-scaling-stroke"
          />
          <text
            :x="ghostRect.rect.x + ghostRect.rect.w / 2"
            :y="ghostRect.rect.y - 120"
            class="preview-label"
            text-anchor="middle"
          >
            {{ formatLength(ghostRect.rect.w) }} × {{ formatLength(ghostRect.rect.h) }}
          </text>
        </g>
      </g>

      <g
        v-if="previewRect"
        id="layer-preview-item"
        pointer-events="none"
        :transform="poseTransform(previewRect.item.angle, previewRect.item.origin)"
      >
        <rect
          :x="previewRect.rect.x"
          :y="previewRect.rect.y"
          :width="previewRect.rect.w"
          :height="previewRect.rect.h"
          class="preview-rect"
          :style="{ strokeDasharray: dash(8, 5) }"
          vector-effect="non-scaling-stroke"
        />
        <text
          :x="previewRect.rect.x + previewRect.rect.w / 2"
          :y="previewRect.rect.y - 120"
          class="preview-label"
          text-anchor="middle"
        >
          {{ formatLength(previewRect.rect.w) }} × {{ formatLength(previewRect.rect.h) }}
        </text>
      </g>

      <g v-if="openingPreview" id="layer-preview-opening" pointer-events="none">
        <OpeningSymbol
          :kind="openingPreview.kind"
          :point="openingPreview.point"
          :angle="openingPreview.angle"
          :width="openingPreview.width"
          :thickness="openingThickness"
          :swing="openingPreview.swing"
          :side="openingPreview.side"
          :sign="openingFrame(openingPreview.point, openingPreview.angle).sign"
          preview
          :invalid="!openingPreview.valid"
        />
        <text
          :x="previewOpeningLabel.x"
          :y="previewOpeningLabel.y"
          :class="['preview-label', { 'is-invalid': !openingPreview.valid }]"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ formatLength(openingPreview.width) }}{{ openingPreview.valid ? '' : ' · 不可放' }}
        </text>
      </g>

      <g v-if="previewTrayPoints" id="layer-preview-tray" pointer-events="none">
        <polyline
          :points="pointsAttr(previewTrayPoints)"
          fill="none"
          class="preview-tray-line"
          :style="{ strokeDasharray: dash(10, 6) }"
          vector-effect="non-scaling-stroke"
        />
        <text
          :x="previewTrayPoints[previewTrayPoints.length - 1]!.x"
          :y="previewTrayPoints[previewTrayPoints.length - 1]!.y - 140"
          class="preview-label"
          text-anchor="middle"
        >
          {{ formatLength(previewTrayLength) }}
        </text>
      </g>
      <g id="layer-selection" pointer-events="none">
        <!-- 多选：每个选中项一个外接虚线框（主选中实线加粗） -->
        <rect
          v-for="extent in selectedBoxes"
          :key="`sel-${extent.id}`"
          :x="extent.box.minX - 30"
          :y="extent.box.minY - 30"
          :width="extent.box.width + 60"
          :height="extent.box.height + 60"
          :class="['selection-rect', { 'is-primary': extent.primary }]"
          :style="extent.primary ? undefined : { strokeDasharray: dash(8, 5) }"
          vector-effect="non-scaling-stroke"
        />
        <g v-if="selectedPose" :transform="poseTransform(selectedPose.angle, selectedPose.origin)">
          <rect
            v-if="selectedIds.length <= 1"
            :x="selectedPose.rect.x - 30"
            :y="selectedPose.rect.y - 30"
            :width="selectedPose.rect.w + 60"
            :height="selectedPose.rect.h + 60"
            class="selection-rect"
            :style="{ strokeDasharray: dash(8, 5) }"
            vector-effect="non-scaling-stroke"
          />
        </g>
        <!-- 多选整组拖动：跟随指针的联合预览框 -->
        <rect
          v-if="groupDragBox"
          :x="groupDragBox.minX - 30"
          :y="groupDragBox.minY - 30"
          :width="groupDragBox.width + 60"
          :height="groupDragBox.height + 60"
          class="selection-rect is-group"
          :style="{ strokeDasharray: dash(12, 6) }"
          vector-effect="non-scaling-stroke"
        />
        <!-- 框选矩形 -->
        <rect
          v-if="boxRect"
          :x="boxRect.x"
          :y="boxRect.y"
          :width="boxRect.w"
          :height="boxRect.h"
          class="select-box"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g v-if="stage === 'room'" id="layer-room-handles">
        <!-- 边命中层：透明粗线，放在顶点下面，保证顶点优先命中 -->
        <line
          v-for="edge in outlineEdges"
          :key="`edge-hit-${edge.index}`"
          :data-edge="edge.index"
          :x1="edge.start.x"
          :y1="edge.start.y"
          :x2="edge.end.x"
          :y2="edge.end.y"
          :style="{ strokeWidth: edgeHitWidth, cursor: edgeCursor(edge.index) }"
          class="edge-hit"
        />
        <line
          v-if="highlightEdgeIndex >= 0"
          :x1="outlineEdges[highlightEdgeIndex]?.start.x"
          :y1="outlineEdges[highlightEdgeIndex]?.start.y"
          :x2="outlineEdges[highlightEdgeIndex]?.end.x"
          :y2="outlineEdges[highlightEdgeIndex]?.end.y"
          class="edge-active"
          pointer-events="none"
          vector-effect="non-scaling-stroke"
        />
        <circle
          v-for="(point, index) in activeOutline"
          :key="`vertex-hit-${index}`"
          :data-vertex="index"
          :cx="point.x"
          :cy="point.y"
          :r="vertexHitRadius"
          class="vertex-hit"
        />
        <circle
          v-for="(point, index) in activeOutline"
          :key="`vertex-${index}`"
          :cx="point.x"
          :cy="point.y"
          :r="90"
          :class="[
            'handle',
            'vertex-handle',
            {
              'is-active': activeVertexIndex === index,
              'is-selected': selectedVertexIndex === index,
            },
          ]"
          pointer-events="none"
          vector-effect="non-scaling-stroke"
        />
      </g>

      <g id="layer-north">
        <circle
          :cx="northCompass.cx"
          :cy="northCompass.cy"
          :r="northCompass.radius"
          class="north-ring"
          pointer-events="all"
          @pointerdown.stop="onNorthPick"
          vector-effect="non-scaling-stroke"
        />
        <g
          :transform="`rotate(${northCompass.angle} ${northCompass.cx} ${northCompass.cy})`"
          pointer-events="none"
        >
          <polygon :points="northNeedles.north" class="north-needle" />
          <polygon :points="northNeedles.south" class="north-needle-back" />
        </g>
        <text
          :x="northCompass.cx"
          :y="northCompass.cy - northCompass.radius - northCompass.labelGap"
          class="north-label"
          :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
          text-anchor="middle"
          dominant-baseline="auto"
          pointer-events="none"
        >
          N
        </text>
      </g>

      <g v-if="isDrawing" id="layer-draft" pointer-events="none">
        <polyline
          v-if="draftLinePoints.length >= 2"
          :points="pointsAttr(draftLinePoints)"
          class="draft-line"
          fill="none"
          :style="{ strokeDasharray: dash(6, 4) }"
          vector-effect="non-scaling-stroke"
        />
        <text
          v-if="draftSegment && showDimensions"
          :x="draftSegment.text.x"
          :y="draftSegment.text.y"
          :transform="draftSegment.transform"
          class="dim-text live"
          :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
          text-anchor="middle"
          dominant-baseline="middle"
        >
          {{ draftSegment.label }} · {{ draftSegment.angle }}
        </text>
        <circle
          v-for="(point, index) in draftOutline"
          :key="`draft-${index}`"
          :cx="point.x"
          :cy="point.y"
          r="90"
          class="handle draft-handle"
          vector-effect="non-scaling-stroke"
        />
      </g>
      <g v-if="hoverPoint && tool !== 'pan'" id="layer-crosshair" pointer-events="none">
        <line
          v-for="ray in cursorRays"
          :key="`ray-${ray.dir}`"
          :data-dir="ray.dir"
          :x1="ray.from.x"
          :y1="ray.from.y"
          :x2="ray.to.x"
          :y2="ray.to.y"
          class="crosshair-ray"
          vector-effect="non-scaling-stroke"
        />
        <!-- 射线末端：被墙/实体挡住的那个点，画一道短 tick 当作测点 -->
        <line
          v-for="tick in cursorRayTicks"
          :key="`tick-${tick.dir}`"
          :x1="tick.x1"
          :y1="tick.y1"
          :x2="tick.x2"
          :y2="tick.y2"
          class="crosshair-tick"
          vector-effect="non-scaling-stroke"
        />
        <!-- 光标处始终有一个小十字：即使被实体包住也看得见光标 -->
        <line
          :x1="hoverPoint.x - screen.px(11)"
          :y1="hoverPoint.y"
          :x2="hoverPoint.x + screen.px(11)"
          :y2="hoverPoint.y"
          class="crosshair-arm"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="hoverPoint.x"
          :y1="hoverPoint.y - screen.px(11)"
          :x2="hoverPoint.x"
          :y2="hoverPoint.y + screen.px(11)"
          class="crosshair-arm"
          vector-effect="non-scaling-stroke"
        />
        <circle :cx="hoverPoint.x" :cy="hoverPoint.y" :r="screen.px(2.2)" class="crosshair-dot" />
        <!-- 距离读数就在十字光标射线上：每根射线到遮挡物的净距 -->
        <text
          v-for="label in cursorRayLabels"
          :key="`label-${label.dir}`"
          :x="label.x"
          :y="label.y"
          :text-anchor="label.anchor"
          class="crosshair-label"
          dominant-baseline="middle"
          :style="{ fontSize: labelFontSize, strokeWidth: labelHaloWidth }"
        >
          {{ label.text }}
        </text>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type {
  BBox,
  ColumnItem,
  KeepoutItem,
  LayoutDoc,
  LayoutScene,
  OpeningKind,
  OpeningSide,
  OpeningSwing,
  PowerFamily,
  StageKey,
  ToolMode,
} from '../model/types'
import type { Point, Rect } from '../types'
import {
  activeLevel,
  clampOpeningOnWall,
  MAX_OPENING_WALL_DISTANCE,
  nearestWallEdge,
  openingFromSpan,
  openingsOnLevel,
  projectOnEdge,
  stairsVisibleOn,
  type OpeningPlacement,
  type WallEdge,
} from '../model/levels'
import { snapAxes, type SnapContext, type SnapKind } from '../model/snap'
import { buildSnapContext } from '../model/snapContext'
import { pairGap, boxOf } from '../model/clearance'
import { draggedBox, itemBox } from '../model/multiSelect'
import { rectCenteredAt, visualCenter } from '../model/centerDrag'
import { crosshairRays, type CrosshairRay, type RayDir } from '../model/crosshairRays'
import { bboxOfPoints } from '../model/geom'
import { distanceAlongNormal, edgeFrame, stretchEdge } from '../model/edgeDrag'
import { angleMeasure, arcPolyline, bisector, distanceMeasure } from '../model/measure'
import { decodeSelection, encodeEdge, encodeVertex } from '../model/selection'
import { DEFAULT_SNAP_GRID, normalizeSnapGrid, renderGridStep } from '../model/grid'
import {
  directionOf,
  linearDimension,
  readableAngle,
  type DimensionGeometry,
} from '../model/dimensions'
import type { PlacementSize } from '../ui/usePlacementPrefs'
import { equipmentFill } from '../ui/equipmentColors'
import { createScreenSpace, screenScaleOf } from './screenScale'
import { contentBoxOf, contentOverflows, withAspect, type ViewBoxRect } from './viewMath'
import { useViewport } from './useViewport'
import DimensionShape from './DimensionShape.vue'
import OpeningSymbol from './OpeningSymbol.vue'

const props = withDefaults(
  defineProps<{
    doc: LayoutDoc
    scene: LayoutScene
    stage: StageKey
    tool: ToolMode
    selection: string | null
    /** 多选集合（含主选中）；缺省按 `selection` 单值处理 */
    selectionIds?: string[]
    changedIds: string[]
    showGrid: boolean
    showLabels: boolean
    showRows: boolean
    showEquipment: boolean
    /** 机柜是否显示（配套步骤只看配套） */
    showCabinets?: boolean
    /** 图例点击后的高亮请求（nonce 变化即重播动画） */
    flash?: { key: string; nonce: number } | null
    showTrays: boolean
    showCables: boolean
    showDimensions: boolean
    /** 静电地板图层开关（默认开） */
    showFloor?: boolean
    stale: boolean
    /** 当前编辑楼层 */
    levelId?: string
    /** 当前工具的放置参数（尺寸/角度/洞宽） */
    placement?: PlacementSize | null
    /** 吸附开关 */
    snap?: boolean
    /** 角度标注开关 */
    showAngles?: boolean
    /** 辅助线图层开关 */
    showGuides?: boolean
    /** 正交绘制（默认关，按住 Shift 临时自由） */
    ortho?: boolean
    /** 吸附网格步长（mm），与缩放解耦；缺省 100 */
    snapGrid?: number
  }>(),
  {
    showRows: true,
    showEquipment: true,
    showCabinets: true,
    flash: null,
    showFloor: true,
    snap: true,
    showAngles: false,
    showGuides: true,
    ortho: false,
    snapGrid: DEFAULT_SNAP_GRID,
    selectionIds: () => [],
  },
)

const snapGrid = computed(() => normalizeSnapGrid(props.snapGrid))

interface OpeningPlacementPayload {
  kind: OpeningKind
  point: Point
  angle: number
  wallEdgeIndex: number
  width: number
}

const emit = defineEmits<{
  select: [id: string | null]
  /** Ctrl 单击：在集合里切换去留 */
  'toggle-select': [id: string]
  /** Shift 单击：并入集合 */
  'add-select': [id: string]
  /** 框选：世界坐标矩形 */
  'select-box': [rect: Rect]
  /** 多选拖动松手：整组位移 */
  'commit-move-many': [ids: string[], dx: number, dy: number]
  /** 格式刷：点中的目标 */
  'brush-target': [id: string]
  'commit-outline': [points: Point[]]
  'commit-vertex': [index: number, point: Point]
  'commit-edge': [payload: { index: number; outline: Point[] }]
  'insert-vertex': [index: number, point: Point]
  'delete-vertex': [index: number]
  'commit-move': [id: string, rect: Rect]
  'commit-tray-point': [id: string, index: number, point: Point]
  'commit-tray': [points: Point[]]
  'commit-ac-pipe': [points: Point[]]
  'place-opening': [payload: OpeningPlacementPayload]
  'commit-opening': [id: string, point: Point, angle: number, wallEdgeIndex: number]
  place: [tool: ToolMode, point: Point]
  'place-rect': [tool: ToolMode, rect: Rect]
  'place-rejected': [message: string]
  'commit-merge': [points: Point[]]
  'commit-cut': [points: Point[]]
  'commit-floor-cut': [points: Point[]]
  'commit-floor-area': [points: Point[]]
  'commit-guide': [points: Point[]]
  cursor: [point: Point]
  'delete-selection': []
  /** 内容越出当前视图（供状态栏提示"适应"） */
  overflow: [value: boolean]
  /** 点了指北针（父组件弹角度调节） */
  'pick-north': []
}>()

type DragState =
  | { type: 'pan'; startClient: Point; startView: { x: number; y: number } }
  | {
      type: 'item'
      id: string
      /** 按下点（世界坐标）：只用来判断"点选"还是"真拖"，不作为位移基准 */
      pressWorld: Point
      /** 拖拽锚点 = 图元的视觉中心，跟手的是它 */
      anchor: Point
      original: Rect
      current: Rect
      /** 越过起步阈值后才开始按中心跟手，避免单击选中时图元闪一下 */
      armed: boolean
    }
  | { type: 'group'; ids: string[]; startWorld: Point; delta: { x: number; y: number } }
  | { type: 'box'; start: Point; current: Point }
  | { type: 'vertex'; index: number; current: Point }
  | { type: 'edge'; index: number; distance: number }
  | { type: 'tray-point'; id: string; index: number; current: Point }
  | { type: 'opening'; id: string; current: Point; angle: number; wallEdgeIndex: number }
  | { type: 'draw-item'; tool: ToolMode; start: Point; current: Point }
  | {
      type: 'draw-opening'
      kind: OpeningKind
      edge: WallEdge
      startT: number
      currentT: number
      placement: OpeningPlacement
    }

const svgRef = ref<SVGSVGElement | null>(null)
const rootRef = ref<HTMLElement | null>(null)
const drag = ref<DragState | null>(null)
const draftOutline = ref<Point[]>([])
/** 直接距离输入的缓冲区：绘制墙/走线架时敲数字，回车按该长度落点（CAD 直接距离输入） */
const typedLength = ref('')
const draftTray = ref<Point[]>([])
const hoverPoint = ref<Point | null>(null)
const canvasSize = ref({ w: 0, h: 0 })
const snapMarker = ref<Point | null>(null)
const snapKind = ref<SnapKind | null>(null)
/** 逐轴对齐参考线：命中时画一条贯穿画布的虚线（x=竖线坐标，y=横线坐标） */
/** 长按/微调气泡：名称 + 外形 + 最近净距（显隐由定时器控制） */
const bubble = ref<{ id: string; x: number; y: number; text: string } | null>(null)
let bubbleTimer: ReturnType<typeof setTimeout> | null = null
let pressTimer: ReturnType<typeof setTimeout> | null = null
let pressAt: { x: number; y: number } | null = null

function cancelLongPress(): void {
  if (pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = null
  }
  pressAt = null
}

/** 显示对象气泡：长按 500ms、或页面在微调后调用（1s）。 */
function showBubble(id: string, duration = 2600, tag = ''): void {
  const item = props.scene.equipment.find((entry) => entry.id === id)
  if (!item) return
  let nearest = Number.POSITIVE_INFINITY
  for (const other of props.scene.equipment) {
    if (other.id === id) continue
    const gap = pairGap(
      { id: item.id, rect: item.rect, rotation: item.rotation ?? 0 },
      { id: other.id, rect: other.rect, rotation: other.rotation ?? 0 },
    )
    nearest = Math.min(nearest, Math.max(gap.x, gap.y))
  }
  const parts = [item.label, `${Math.round(item.rect.w)}×${Math.round(item.rect.h)}`]
  if (Number.isFinite(nearest)) parts.push(`净距 ${Math.round(nearest)}mm`)
  if (tag) parts.push(tag)
  bubble.value = {
    id,
    x: item.rect.x + item.rect.w / 2,
    y: item.rect.y,
    text: parts.join('｜'),
  }
  if (bubbleTimer) clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(() => {
    bubble.value = null
    bubbleTimer = null
  }, duration)
}

/** 微调后 1s 隐去：方向键微调时短暂显示同一气泡。 */
function flashNudge(id: string): void {
  showBubble(id, 1000, '微调')
}
const snapKindLabel = computed(() => {
  const labels: Record<SnapKind, string> = {
    'guide-end': '辅助线',
    vertex: '顶点',
    'item-corner': '角点',
    midpoint: '中点',
    edge: '边',
    grid: '网格',
    'edge-line': '对齐边',
    'center-line': '中线',
  }
  return snapKind.value ? labels[snapKind.value] : ''
})

const CABLE_COLORS: Record<string, string> = {
  ac: '#e63946',
  dc: '#1d3557',
  fiber: '#2a9d8f',
  signal: '#8e44ad',
}

const OPENING_TOOLS: ToolMode[] = ['place-door', 'place-window', 'place-feeder-window']
const OPENING_TOOL_KINDS: Partial<Record<ToolMode, OpeningKind>> = {
  'place-door': 'door-single',
  'place-window': 'window-sliding',
  'place-feeder-window': 'feeder-window',
}

const keepouts = computed(() =>
  props.doc.items.filter((item): item is KeepoutItem => item.kind === 'keepout'),
)
const columns = computed(() =>
  props.doc.items.filter((item): item is ColumnItem => item.kind === 'column'),
)
const activeLevelId = computed(() => activeLevel(props.doc, props.levelId).id)
const activeOutline = computed(() => activeLevel(props.doc, props.levelId).outline)
const stairs = computed(() => stairsVisibleOn(props.doc, activeLevelId.value))
const openings = computed(() => openingsOnLevel(props.doc, activeLevelId.value))
const guides = computed(() =>
  (props.doc.guides ?? []).filter((guide) => guide.levelId === activeLevelId.value),
)
const visibleEquipment = computed(() =>
  props.showCabinets
    ? props.scene.equipment
    : props.scene.equipment.filter((item) => item.kind !== 'cabinet'),
)
const isOpeningTool = computed(() => OPENING_TOOLS.includes(props.tool))
const isPolygonTool = computed(() =>
  ['draw-room', 'draw-room-merge', 'draw-room-cut', 'draw-floor-cut', 'draw-floor-area'].includes(
    props.tool,
  ),
)

const levelWallThickness = computed(() => activeLevel(props.doc, props.levelId).wallThickness)
const wallBandPath = computed(() => polygonPath([props.scene.wallOutline, props.scene.outline]))

const maskRect = computed(() => {
  const bbox = props.scene.bbox
  const margin = Math.max(2000, levelWallThickness.value * 6)
  return {
    x: bbox.minX - margin,
    y: bbox.minY - margin,
    w: bbox.width + margin * 2,
    h: bbox.height + margin * 2,
  }
})

const openingThickness = computed(() => Math.max(levelWallThickness.value, 80))

function roomCentroid(): Point {
  const outline = props.scene.outline
  const count = Math.max(1, outline.length)
  return {
    x: outline.reduce((sum, point) => sum + point.x, 0) / count,
    y: outline.reduce((sum, point) => sum + point.y, 0) / count,
  }
}

function openingFrame(
  point: Point,
  angle: number,
): {
  dir: Point
  normal: Point
  sign: number
} {
  const rad = (angle * Math.PI) / 180
  const dir = { x: Math.cos(rad), y: Math.sin(rad) }
  const normal = { x: -Math.sin(rad), y: Math.cos(rad) }
  const center = roomCentroid()
  const sign = (point.x - center.x) * normal.x + (point.y - center.y) * normal.y >= 0 ? 1 : -1
  return { dir, normal, sign }
}

function openingCutoutPoints(opening: { point: Point; angle: number; width: number }): string {
  const { dir, normal, sign } = openingFrame(opening.point, opening.angle)
  const outwardNorm = { x: normal.x * sign, y: normal.y * sign }
  // 与 OpeningSymbol 的洞口面板同尺寸：沿墙 ±洞宽/2、法向 [0, 墙厚]。
  // 早先两侧各留 20/60 mm 余量，墙洞里会浮着一个小矩形，看着像没嵌进墙。
  const halfW = opening.width / 2
  const inner = 0
  const outer = openingThickness.value
  const corners: Array<[number, number]> = [
    [-halfW, inner],
    [halfW, inner],
    [halfW, outer],
    [-halfW, outer],
  ]
  return corners
    .map(([along, out]) => {
      const x = opening.point.x + dir.x * along + outwardNorm.x * out
      const y = opening.point.y + dir.y * along + outwardNorm.y * out
      return `${x},${y}`
    })
    .join(' ')
}

const openingCutouts = computed(() => openings.value.map(openingCutoutPoints))

function openingLabelPoint(opening: { point: Point; angle: number }): Point {
  const { normal, sign } = openingFrame(opening.point, opening.angle)
  // 标签放在房间内侧，避免贴外墙时被画布裁掉
  const offset = openingThickness.value + 220
  return {
    x: opening.point.x - normal.x * sign * offset,
    y: opening.point.y - normal.y * sign * offset,
  }
}

const previewOpeningLabel = computed<Point>(() => {
  const preview = openingPreview.value
  if (!preview) return { x: 0, y: 0 }
  const { normal, sign } = openingFrame(preview.point, preview.angle)
  const offset = openingThickness.value + 220
  return {
    x: preview.point.x - normal.x * sign * offset,
    y: preview.point.y - normal.y * sign * offset,
  }
})

function polygonPath(rings: Point[][]): string {
  return rings
    .filter((ring) => ring.length >= 3)
    .map((ring) => `M${ring.map((point) => `${point.x} ${point.y}`).join(' L')} Z`)
    .join(' ')
}

/** 角度标注：顶点内角画圆弧 + 屏幕字号文字，边方位角只留文字 */
const angleLabels = computed(() => {
  const outline = props.scene.outline
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  const items: Array<{ key: string; text: Point; transform: string; label: string }> = []

  // 边方位角：沿外法线屏幕 12 px 处，文字随边旋转
  outline.forEach((start, index) => {
    const end = outline[(index + 1) % outline.length]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const length = Math.hypot(dx, dy)
    if (length < 1) return
    let normalX = dy / length
    let normalY = -dx / length
    const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    if ((mid.x - centroid.x) * normalX + (mid.y - centroid.y) * normalY < 0) {
      normalX = -normalX
      normalY = -normalY
    }
    const gap = screen.value.px(12)
    const text = { x: mid.x + normalX * gap, y: mid.y + normalY * gap }
    const raw = (Math.atan2(dy, dx) * 180) / Math.PI
    items.push({
      key: `edge-angle-${index}`,
      text,
      transform: `rotate(${readableAngle(raw).toFixed(1)} ${text.x} ${text.y})`,
      label: `${((raw + 360) % 360).toFixed(1)}°`,
    })
  })

  // 顶点内角：文字放在角平分线上，圆弧由 angleArcs 负责
  outline.forEach((vertex, index) => {
    const previous = outline[(index - 1 + outline.length) % outline.length]!
    const next = outline[(index + 1) % outline.length]!
    const measured = angleMeasure(previous, vertex, next)
    if (measured.armA < 1 || measured.armC < 1) return
    const dir = bisector(measured.fromDeg, measured.toDeg)
    const gap = screen.value.px(30)
    const text = { x: vertex.x + dir.x * gap, y: vertex.y + dir.y * gap }
    items.push({
      key: `vertex-angle-${index}`,
      text,
      transform: `rotate(${readableAngle((measured.fromDeg + measured.toDeg) / 2).toFixed(1)} ${text.x} ${text.y})`,
      label: `${measured.angle.toFixed(1)}°`,
    })
  })

  return items
})

/** 顶点内角的圆弧（屏幕恒定半径），明确"是哪两条边之间的角" */
const angleArcs = computed(() => {
  const outline = props.scene.outline
  if (outline.length < 3) return []
  const radius = screen.value.px(18)
  const arcs: Array<{ key: string; points: string }> = []
  outline.forEach((vertex, index) => {
    const previous = outline[(index - 1 + outline.length) % outline.length]!
    const next = outline[(index + 1) % outline.length]!
    const measured = angleMeasure(previous, vertex, next)
    if (measured.armA < 1 || measured.armC < 1) return
    arcs.push({
      key: `angle-arc-${index}`,
      points: pointsAttr(arcPolyline(vertex.x, vertex.y, radius, measured.fromDeg, measured.toDeg)),
    })
  })
  return arcs
})

function stairLabel(stair: { label: string; fromLevelId: string; toLevelId: string }): string {
  const from = props.doc.levels.find((level) => level.id === stair.fromLevelId)
  const to = props.doc.levels.find((level) => level.id === stair.toLevelId)
  return `${stair.label} ${from?.name ?? ''}→${to?.name ?? ''}`.trim()
}
const outsideIds = computed(() => {
  const ids = new Set<string>()
  for (const issue of props.scene.issues) {
    if (issue.id.startsWith('cab-out-') || issue.id.startsWith('support-out-')) {
      for (const id of issue.elementIds) ids.add(id)
    }
  }
  for (const check of props.scene.checks) {
    if (check.key === 'tray-outside' && !check.pass) {
      for (const id of check.elementIds) ids.add(id)
    }
  }
  return ids
})

const canvasAspect = computed(() =>
  canvasSize.value.w > 0 && canvasSize.value.h > 0 ? canvasSize.value.w / canvasSize.value.h : null,
)

/** 冻结的内容范围：只在挂载 / 切楼层 / 点"适应" / 换文档时更新。 */
const contentBox = ref<ViewBoxRect | null>(null)

function contentBoxFromScene(): ViewBoxRect {
  const bbox = props.scene.bbox
  const width = bbox.width > 0 ? bbox.width : 12000
  const height = bbox.height > 0 ? bbox.height : 8000
  return contentBoxOf({ ...bbox, width, height })
}

/**
 * 视图基准 = 冻结内容 + 容器宽高比。
 * 改墙厚/拖顶点/加图元都不改 contentBox，所以 viewBox 不会被重排；
 * 容器尺寸变化只经 withAspect 扩展覆盖范围，中心不动、zoom/pan 不重置。
 * 额外预留一圈"标注带"（屏幕 72 px），保证尺寸线、箭头和文字不被画布裁掉。
 */
const baseView = computed(() => {
  const content = contentBox.value ?? contentBoxFromScene()
  const aspect = canvasAspect.value
  const fitted = withAspect(content, aspect)
  const canvasWidth = canvasSize.value.w
  if (canvasWidth <= 0) return fitted
  const scale0 = fitted.w / canvasWidth
  const pad = 80 * scale0
  return withAspect(
    { x: fitted.x - pad, y: fitted.y - pad, w: fitted.w + pad * 2, h: fitted.h + pad * 2 },
    aspect,
  )
})

const viewport = useViewport(() => baseView.value)
const { panX, panY } = viewport
const viewRect = viewport.viewRect

/** 内容是否越出当前视图：只在状态栏提示，不做自动跟随。 */
const contentOverflow = computed(() => contentOverflows(props.scene.bbox, viewRect.value))

watch(contentOverflow, (value) => emit('overflow', value), { immediate: true })

/*
 * 冻结时机：切楼层，以及父组件在导入/重置后显式调用 fit()。
 * 不能 watch props.doc 的引用：文档每次编辑都是新对象，那样等于"改一笔就重排视图"。
 */
watch(
  () => props.levelId,
  () => freezeBase(),
)

/** 屏幕尺度：所有"屏幕恒定"的线宽/虚线/命中带都从这里取，见 canvas/screenScale.ts。 */
const screen = computed(() => {
  const { scale: next, canvasMeasured } = screenScaleOf(viewRect.value.w, canvasSize.value.w)
  return createScreenSpace(next, canvasMeasured)
})
const scale = computed(() => screen.value.scale)
const wallBandVisible = computed(
  () =>
    levelWallThickness.value > 0 &&
    levelWallThickness.value * scale.value >= 1.2 &&
    props.scene.wallOutline.length >= 3,
)

const viewBox = computed(() => {
  const rect = viewRect.value
  return `${rect.x.toFixed(1)} ${rect.y.toFixed(1)} ${rect.w.toFixed(1)} ${rect.h.toFixed(1)}`
})

const outlinePoints = computed(() => pointsAttr(activeOutline.value))

/** 静电地板：铺装面环（外环 + 洞）与不铺区环，均为当前层。 */
const floorRings = computed<Point[][]>(() => {
  const floor = props.scene.floor
  if (!floor || floor.kind === 'none') return []
  return floor.rings.filter((ring) => ring.length >= 3)
})
const floorCutRings = computed<Point[][]>(() => props.scene.floor?.cutRings ?? [])
const floorPath = computed(() => polygonPath(floorRings.value))
const isDrawing = computed(() => draftOutline.value.length > 0 || draftTray.value.length > 0)
const draftLinePoints = computed(() => {
  const points = draftOutline.value.length ? draftOutline.value : draftTray.value
  if (!points.length || !hoverPoint.value) return points
  return [...points, hoverPoint.value]
})

const gridStep = computed(() => renderGridStep(snapGrid.value, scale.value))

/** 600 模数粗线（机房地板模数）：网格细线负责"整"，粗线负责"量" */
const GRID_MAJOR_MODULE = 600
function isGridMajor(value: number): boolean {
  const mod = Math.abs(value % GRID_MAJOR_MODULE)
  return mod < 1e-6 || Math.abs(mod - GRID_MAJOR_MODULE) < 1e-6
}

const gridXs = computed(() => {
  const step = gridStep.value
  const rect = viewRect.value
  const result: number[] = []
  const start = Math.ceil(rect.x / step) * step
  for (let x = start; x <= rect.x + rect.w && result.length < 400; x += step) result.push(x)
  return result
})

const gridYs = computed(() => {
  const step = gridStep.value
  const rect = viewRect.value
  const result: number[] = []
  const start = Math.ceil(rect.y / step) * step
  for (let y = start; y <= rect.y + rect.h && result.length < 400; y += step) result.push(y)
  return result
})

const activeVertexIndex = computed(() => (drag.value?.type === 'vertex' ? drag.value.index : -1))

/* ---------------- 尺子 / 量角器 ---------------- */

/** 已点的测量点（世界坐标，会话级，不进文档） */
const measurePoints = ref<Point[]>([])

const measureLimit = computed(() => (props.tool === 'measure' ? 2 : 3))

const measureResult = computed(() => {
  const points = measurePoints.value
  if (props.tool === 'measure' && points.length >= 2) {
    const [a, b] = points as [Point, Point]
    return { kind: 'distance' as const, ...distanceMeasure(a, b), points: [a, b] as Point[] }
  }
  if (props.tool === 'measure-angle' && points.length >= 3) {
    const [a, vertex, c] = points as [Point, Point, Point]
    return {
      kind: 'angle' as const,
      ...angleMeasure(a, vertex, c),
      points: [a, vertex, c] as Point[],
    }
  }
  return null
})

/** 还没点完时的实时读数：尺子第一点后量长度，量角器第二点后量夹角 */
const measurePreview = computed(() => {
  const points = measurePoints.value
  const hover = hoverPoint.value
  if (!hover || points.length === 0) return null

  const readLength = (a: Point, b: Point) => {
    const measured = distanceMeasure(a, b)
    const length = measured.length || 1
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
    const gap = screen.value.px(12)
    return {
      rays: [{ start: a, end: b }],
      arc: null as Point[] | null,
      label: `${formatLength(measured.length)} · ${measured.angle.toFixed(1)}°`,
      labelAt: { x: mid.x + normal.x * gap, y: mid.y + normal.y * gap },
    }
  }

  if (props.tool === 'measure' && points.length === 1) {
    return readLength(points[0]!, hover)
  }
  if (props.tool === 'measure-angle') {
    if (points.length === 1) return readLength(points[0]!, hover)
    if (points.length === 2) {
      const [a, vertex] = points as [Point, Point]
      const measured = angleMeasure(a, vertex, hover)
      const radius = screen.value.px(20)
      const dir = bisector(measured.fromDeg, measured.toDeg)
      return {
        rays: [
          { start: vertex, end: a },
          { start: vertex, end: hover },
        ],
        arc: arcPolyline(vertex.x, vertex.y, radius, measured.fromDeg, measured.toDeg),
        label: `${measured.angle.toFixed(1)}°`,
        labelAt: {
          x: vertex.x + dir.x * screen.value.px(30),
          y: vertex.y + dir.y * screen.value.px(30),
        },
      }
    }
  }
  return null
})

/** 测量图层几何：射线、弧、文字位置（屏幕尺度） */
const measureGeometry = computed(() => {
  const result = measureResult.value
  if (!result) return null
  if (result.kind === 'distance') {
    const [a, b] = result.points as [Point, Point]
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    const length = result.length || 1
    const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length }
    return {
      kind: 'distance' as const,
      rays: [{ start: a, end: b }],
      arc: null as Point[] | null,
      label: `${formatLength(result.length)} · ${result.angle.toFixed(1)}°`,
      labelAt: {
        x: mid.x + normal.x * screen.value.px(12),
        y: mid.y + normal.y * screen.value.px(12),
      },
    }
  }
  const [a, vertex, c] = result.points as [Point, Point, Point]
  const radius = screen.value.px(20)
  const dir = bisector(result.fromDeg, result.toDeg)
  return {
    kind: 'angle' as const,
    rays: [
      { start: vertex, end: a },
      { start: vertex, end: c },
    ],
    arc: arcPolyline(vertex.x, vertex.y, radius, result.fromDeg, result.toDeg),
    label: `${result.angle.toFixed(1)}°`,
    labelAt: {
      x: vertex.x + dir.x * screen.value.px(30),
      y: vertex.y + dir.y * screen.value.px(30),
    },
  }
})

/** 房间每条边（起点/终点/序号），供边命中层与拖拽使用 */
const outlineEdges = computed(() =>
  activeOutline.value.map((start, index) => ({
    index,
    start,
    end: activeOutline.value[(index + 1) % activeOutline.value.length]!,
  })),
)

const edgeHitWidth = computed(() => screen.value.px(10))

const activeEdgeIndex = computed(() => (drag.value?.type === 'edge' ? drag.value.index : -1))

/** 选中/拖动中的构件（顶点优先），用于高亮 */
const selectedPart = computed(() => decodeSelection(props.selection))
const selectedVertexIndex = computed(() => {
  if (drag.value?.type === 'vertex') return drag.value.index
  return selectedPart.value?.kind === 'vertex' ? selectedPart.value.index : -1
})
const highlightEdgeIndex = computed(() => {
  if (activeEdgeIndex.value >= 0) return activeEdgeIndex.value
  return selectedPart.value?.kind === 'edge' ? selectedPart.value.index : -1
})

/** 拖边的实时结果：ok 才画预览，不 ok 时松手会提示原因 */
const edgeStretch = computed(() => {
  if (drag.value?.type !== 'edge') return null
  return stretchEdge(activeOutline.value, drag.value.index, drag.value.distance)
})

/** 边方向决定拖拽光标 */
function edgeCursor(index: number): string {
  const frame = edgeFrame(activeOutline.value, index)
  if (!frame) return 'move'
  const angle = ((Math.atan2(frame.dir.y, frame.dir.x) * 180) / Math.PI + 180) % 180
  if (angle < 22.5 || angle >= 157.5) return 'ns-resize'
  if (angle < 67.5) return 'nwse-resize'
  if (angle < 112.5) return 'ew-resize'
  return 'nesw-resize'
}

function formatLength(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(2)} m`
  return `${Math.round(value)} mm`
}

type CanvasDimension = DimensionGeometry & { major?: boolean; redundant?: boolean }

const wallDimensions = computed(() => buildWallDimensions(activeOutline.value))
/** 与总尺寸重合的边（外轮廓的水平/垂直边）不再重复标注，避免同一数字画两遍 */
const visibleWallDimensions = computed(() => wallDimensions.value.filter((dim) => !dim.redundant))

/** 总尺寸（宽/深）：放在分段标注之外的一层，避免与墙分段尺寸打架。 */
const overallDimensions = computed<CanvasDimension[]>(() => {
  const bbox = props.scene.bbox
  if (!(bbox.width > 0) || !(bbox.height > 0)) return []
  const inner = { x: bbox.minX + bbox.width / 2, y: bbox.minY + bbox.height / 2 }
  const gap = screen.value.px(54)
  return [
    {
      ...linearDimension({
        key: 'overall-width',
        start: { x: bbox.minX, y: bbox.minY },
        end: { x: bbox.maxX, y: bbox.minY },
        offset: gap,
        beyond: screen.value.px(5),
        arrowSize: screen.value.px(8),
        textGap: screen.value.px(10),
        label: formatLength(bbox.width),
        toward: inner,
      }),
      major: true,
    },
    {
      ...linearDimension({
        key: 'overall-depth',
        start: { x: bbox.minX, y: bbox.minY },
        end: { x: bbox.minX, y: bbox.maxY },
        offset: gap,
        beyond: screen.value.px(5),
        arrowSize: screen.value.px(8),
        textGap: screen.value.px(10),
        label: formatLength(bbox.height),
        toward: inner,
      }),
      major: true,
    },
  ]
})

/** 标注文字统一按屏幕字号，缩放时不会忽大忽小 */
const labelFontSize = computed(() => screen.value.px(11))
const labelHaloWidth = computed(() => screen.value.px(3))

const scaleBar = computed(() => {
  const rect = viewRect.value
  const candidates = [500, 1000, 2000, 5000, 10000, 20000, 50000]
  const target = rect.w / 8
  const length = candidates.reduce((best, candidate) =>
    Math.abs(candidate - target) < Math.abs(best - target) ? candidate : best,
  )
  // 左下角（视图控件上方），右下角留给指北针
  const x1 = rect.x + rect.w * 0.03
  const y1 = rect.y + rect.h * 0.86
  return {
    x1,
    y1,
    x2: x1 + length,
    // 刻度半长与文字偏移按屏幕像素换算，缩放视图时比例尺不跟着变形
    tickHalf: screen.value.px(4),
    labelGap: screen.value.px(9),
    label: formatLength(length),
  }
})

/* ---------------- 指北针 ---------------- */

const northAngle = computed(() => {
  const raw = props.doc.northAngle
  return typeof raw === 'number' && Number.isFinite(raw) ? ((raw % 360) + 360) % 360 : 0
})

const northCompass = computed(() => {
  const rect = viewRect.value
  const radius = screen.value.px(15)
  return {
    cx: rect.x + rect.w * 0.93,
    cy: rect.y + rect.h * 0.85,
    radius,
    labelGap: screen.value.px(5),
    angle: northAngle.value,
  }
})

/** 指针两半：北尖 + 南尾（局部坐标，渲染时整体旋转） */
const northNeedles = computed(() => {
  const { cx, cy, radius } = northCompass.value
  const wing = radius * 0.3
  return {
    north: `${cx},${cy - radius * 0.95} ${cx + wing},${cy} ${cx - wing},${cy}`,
    south: `${cx},${cy + radius * 0.62} ${cx + wing},${cy} ${cx - wing},${cy}`,
  }
})

function onNorthPick(): void {
  emit('pick-north')
}

const draftSegment = computed(() => {
  // 画墙 / 合并面 / 挖洞按多边形绘制；辅助线是两点线段，也同样给实时读数
  const isGuide = props.tool === 'draw-guide'
  if (!isPolygonTool.value && !isGuide) return null
  const anchor = isGuide
    ? draftTray.value[draftTray.value.length - 1]
    : draftOutline.value[draftOutline.value.length - 1]
  if (!anchor || !hoverPoint.value) return null
  const dx = hoverPoint.value.x - anchor.x
  const dy = hoverPoint.value.y - anchor.y
  const length = Math.hypot(dx, dy)
  if (length < 1) return null
  const mid = { x: (anchor.x + hoverPoint.value.x) / 2, y: (anchor.y + hoverPoint.value.y) / 2 }
  const nx = dy / length
  const ny = -dx / length
  const gap = screen.value.px(11)
  const text = { x: mid.x + nx * gap, y: mid.y + ny * gap }
  const raw = (Math.atan2(dy, dx) * 180) / Math.PI
  const readable = ((raw % 360) + 360) % 360
  let rotate = raw
  if (rotate > 90 || rotate < -90) rotate += 180
  return {
    text,
    transform: `rotate(${rotate.toFixed(1)} ${text.x} ${text.y})`,
    label: formatLength(length),
    angle: `${readable.toFixed(1)}°`,
  }
})

interface Pose {
  rect: Rect
  angle: number
  origin: Point
}

function centerOf(rect: Rect): Point {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }
}

function findPose(id: string): Pose | null {
  const equipment = props.scene.equipment.find((item) => item.id === id)
  if (equipment) {
    return { rect: equipment.rect, angle: equipment.rotation, origin: centerOf(equipment.rect) }
  }
  const row = props.scene.rows.find((item) => item.id === id)
  if (row) {
    return {
      rect: { x: row.x, y: row.y, w: row.length, h: row.depth },
      angle: row.angle,
      origin: { x: row.x, y: row.y },
    }
  }
  const stair = props.scene.stairs.find((item) => item.id === id)
  if (stair) {
    return { rect: stair.rect, angle: 0, origin: centerOf(stair.rect) }
  }
  const manual = props.doc.items.find((item) => item.id === id)
  if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) {
    return { rect: manual.rect, angle: 0, origin: centerOf(manual.rect) }
  }
  return null
}

const selectedPose = computed<Pose | null>(() => {
  if (!props.selection) return null
  if (drag.value?.type === 'item' && drag.value.id === props.selection) {
    const pose = findPose(props.selection)
    if (!pose) return null
    const dx = drag.value.current.x - pose.rect.x
    const dy = drag.value.current.y - pose.rect.y
    return {
      rect: drag.value.current,
      angle: pose.angle,
      origin: { x: pose.origin.x + dx, y: pose.origin.y + dy },
    }
  }
  return findPose(props.selection)
})

/** 当前选中集合：优先 props.selectionIds，缺省回落到单值 `selection`。 */
const selectedIds = computed<string[]>(() => {
  if (props.selectionIds && props.selectionIds.length > 0) return props.selectionIds
  return props.selection ? [props.selection] : []
})

function isSelected(id: string): boolean {
  return selectedIds.value.includes(id)
}

/** 多选时主选中（右栏单值面板认它）用实线加粗区分。 */
function isPrimary(id: string): boolean {
  return selectedIds.value.length > 1 && props.selection === id
}

/** 多选时每个选中项的外接框（单选仍用跟随角度的姿态框）。 */
const selectedBoxes = computed(() => {
  if (selectedIds.value.length <= 1) return []
  const out: Array<{ id: string; box: NonNullable<ReturnType<typeof itemBox>>; primary: boolean }> =
    []
  for (const id of selectedIds.value) {
    const box = itemBox(props.doc, props.scene, id, activeLevelId.value)
    if (box) out.push({ id, box, primary: isPrimary(id) })
  }
  return out
})

/** 多选拖动时的整体预览框（世界坐标）。 */
const groupDragBox = computed(() => {
  const state = drag.value
  if (!state || state.type !== 'group') return null
  return draggedBox(
    props.doc,
    props.scene,
    state.ids,
    state.delta.x,
    state.delta.y,
    activeLevelId.value,
  )
})

/** 框选矩形（世界坐标，已归一化）。 */
const boxRect = computed<Rect | null>(() => {
  const state = drag.value
  if (!state || state.type !== 'box') return null
  const x = Math.min(state.start.x, state.current.x)
  const y = Math.min(state.start.y, state.current.y)
  return {
    x,
    y,
    w: Math.abs(state.current.x - state.start.x),
    h: Math.abs(state.current.y - state.start.y),
  }
})

const rowTransform = (row: { x: number; y: number; angle: number }): string | undefined =>
  Math.abs(row.angle) < 1e-6 ? undefined : `rotate(${row.angle} ${row.x} ${row.y})`

const equipmentTransform = (item: { rect: Rect; rotation: number }): string | undefined =>
  poseTransform(item.rotation, centerOf(item.rect))

function poseTransform(angle: number, origin: Point): string | undefined {
  if (Math.abs(angle) < 1e-6) return undefined
  return `rotate(${angle} ${origin.x} ${origin.y})`
}

const vertexHitRadius = computed(() => Math.max(120, viewRect.value.w / 60))

const previewOutline = computed<Point[] | null>(() => {
  if (drag.value?.type === 'vertex') {
    const outline = activeOutline.value.map((point) => ({ ...point }))
    outline[drag.value.index] = { ...drag.value.current }
    return outline
  }
  if (drag.value?.type === 'edge') {
    return edgeStretch.value?.ok ? edgeStretch.value.outline : null
  }
  return null
})

const previewDims = computed(() =>
  previewOutline.value ? buildWallDimensions(previewOutline.value) : [],
)

const previewRect = computed<{ item: Pose; rect: Rect } | null>(() => {
  if (drag.value?.type !== 'item') return null
  const pose = findPose(drag.value.id)
  if (!pose) return null
  const dx = drag.value.current.x - pose.rect.x
  const dy = drag.value.current.y - pose.rect.y
  return {
    item: {
      rect: pose.rect,
      angle: pose.angle,
      origin: { x: pose.origin.x + dx, y: pose.origin.y + dy },
    },
    rect: drag.value.current,
  }
})

const previewTrayPoints = computed<Point[] | null>(() => {
  if (drag.value?.type !== 'tray-point') return null
  const tray = findTray(drag.value.id)
  if (!tray) return null
  const points = tray.points.map((point) => ({ ...point }))
  points[drag.value.index] = { ...drag.value.current }
  return points
})

const previewVertex = computed<Point | null>(() =>
  drag.value?.type === 'vertex' ? drag.value.current : null,
)

const openingPreview = computed<{
  point: Point
  angle: number
  width: number
  valid: boolean
  kind: OpeningKind
  swing: OpeningSwing
  side: OpeningSide
} | null>(() => {
  const state = drag.value
  if (state?.type === 'opening') {
    const opening = props.doc.openings.find((item) => item.id === state.id)
    if (!opening) return null
    return {
      point: state.current,
      angle: state.angle,
      width: opening.width,
      valid: true,
      kind: opening.openingKind,
      swing: opening.swing ?? 'left',
      side: opening.side ?? 'in',
    }
  }
  if (state?.type === 'draw-opening') {
    const placement = state.placement
    return {
      point: placement.point,
      angle: placement.angle,
      width: placement.width,
      valid: placement.valid,
      kind: state.kind,
      swing: 'left',
      side: 'in',
    }
  }
  if (!isOpeningTool.value || !hoverPoint.value || !props.placement) return null
  const edge = nearestWallEdge(activeOutline.value, snapAt(hoverPoint.value))
  if (!edge) return null
  const placement = clampOpeningOnWall(activeOutline.value, edge, props.placement.width)
  return {
    point: placement.point,
    angle: placement.angle,
    width: placement.width,
    valid: placement.valid && edge.distance <= MAX_OPENING_WALL_DISTANCE,
    kind: OPENING_TOOL_KINDS[props.tool] ?? 'door-single',
    swing: 'left',
    side: 'in',
  }
})

const RECT_TOOLS: ToolMode[] = [
  'place-column',
  'place-keepout',
  'place-stair',
  'place-power',
  'place-battery',
  'place-ac',
  'place-generator',
  'place-ground-bar',
]
const isRectTool = computed(() => RECT_TOOLS.includes(props.tool))

function normalizeRect(start: Point, end: Point): Rect {
  return {
    x: Math.round(Math.min(start.x, end.x)),
    y: Math.round(Math.min(start.y, end.y)),
    w: Math.round(Math.abs(end.x - start.x)),
    h: Math.round(Math.abs(end.y - start.y)),
  }
}

const ghostRect = computed<{ rect: Rect; rotation: number } | null>(() => {
  const state = drag.value
  if (state?.type === 'draw-item') {
    return { rect: normalizeRect(state.start, state.current), rotation: 0 }
  }
  if (!isRectTool.value || !hoverPoint.value || !props.placement) return null
  const point = snapAt(hoverPoint.value)
  const size = props.placement
  // 不再二次取整：`snapAt` 已经做了"对齐线优先、网格兜底"，
  // 再按网格四舍五入会把吸到的对齐线（可能是 1050 这类非整百值）又推走。
  const centerX = point.x
  const centerY = point.y
  return {
    rect: {
      x: centerX - size.w / 2,
      y: centerY - size.h / 2,
      w: size.w,
      h: size.h,
    },
    rotation: size.rotation,
  }
})

const ghostRectTransform = computed(() => {
  const ghost = ghostRect.value
  if (!ghost || Math.abs(ghost.rotation) < 1e-6) return undefined
  const cx = ghost.rect.x + ghost.rect.w / 2
  const cy = ghost.rect.y + ghost.rect.h / 2
  return `rotate(${ghost.rotation} ${cx} ${cy})`
})

/* ---------------- 十字光标射线（被墙/实体挡住就停） ---------------- */

/** 正在拖动/放置的对象自身：射线从它的边界出发，不从预览框内部穿过去 */
function subjectBox(): { box: BBox; exclude: Set<string> } | null {
  const state = drag.value
  if (state?.type === 'item') {
    return {
      box: boxOf(state.current, findPose(state.id)?.angle ?? 0),
      exclude: new Set([state.id]),
    }
  }
  if (state?.type === 'group') {
    const box = draggedBox(
      props.doc,
      props.scene,
      state.ids,
      state.delta.x,
      state.delta.y,
      activeLevelId.value,
    )
    return box ? { box, exclude: new Set(state.ids) } : null
  }
  if (state?.type === 'draw-item') {
    return { box: boxOf(normalizeRect(state.start, state.current)), exclude: new Set() }
  }
  const ghost = ghostRect.value
  if (ghost && isRectTool.value)
    return { box: boxOf(ghost.rect, ghost.rotation), exclude: new Set() }
  return null
}

const cursorRays = computed<CrosshairRay[]>(() => {
  const at = hoverPoint.value
  if (!at || props.tool === 'pan' || drag.value?.type === 'pan') return []
  const subject = subjectBox()
  let originBox = subject?.box
  const exclude = new Set(subject?.exclude ?? [])

  /**
   * 只让**画布上看得见**的东西挡射线。第 4 步之前的机柜、被关掉的设备图层都还在
   * scene 里，但不渲染；拿它们当挡板，光标就会在半空中停住（"被看不见的东西挡住"）。
   */
  const boxes: BBox[] = []
  if (props.showEquipment) {
    for (const item of visibleEquipment.value) {
      if (exclude.has(item.id)) continue
      boxes.push(boxOf(item.rect, item.rotation ?? 0))
    }
  }
  // 只挡"实体"：行带与禁布是布局辅助区，不是实体，射线不应在半空中停住
  for (const column of columns.value) boxes.push(boxOf(column.rect))
  for (const stair of stairs.value) boxes.push(boxOf(stair.rect))

  // 光标正好落在某个实体里：以该实体为起点盒（射线从它边界射出），而不是整根消失
  if (!originBox) {
    const containing = [...boxes].find(
      (box) => at.x >= box.minX && at.x <= box.maxX && at.y >= box.minY && at.y <= box.maxY,
    )
    if (containing) {
      originBox = containing
      boxes.splice(boxes.indexOf(containing), 1)
    }
  }

  // 内轮廓 + 外轮廓都算墙：从室外看，射线停在外墙面，不再穿过墙带
  const walls = [props.scene.wallOutline, props.scene.outline, ...props.scene.holes].filter(
    (ring) => ring.length >= 3,
  )
  const rect = viewRect.value
  return crosshairRays(
    at,
    { minX: rect.x, minY: rect.y, maxX: rect.x + rect.w, maxY: rect.y + rect.h },
    { walls, boxes },
    originBox,
  )
})

/* ---------------- 十字光标上的距离读数（选择 / 放置模式同一套） ---------------- */

interface RayTick {
  dir: RayDir
  x1: number
  y1: number
  x2: number
  y2: number
}

interface RayLabel {
  dir: RayDir
  x: number
  y: number
  anchor: 'start' | 'end'
  text: string
}

/** 文字锚点：横向射线让文字收向房间内侧，竖向射线挂在射线右侧 */
const RAY_LABEL_ANCHOR: Record<RayDir, 'start' | 'end'> = {
  left: 'end',
  right: 'start',
  up: 'start',
  down: 'start',
}

/**
 * 要读数的射线：只算**真被墙/实体挡住**的那些。延伸到视口边缘的射线长度随
 * 缩放/平移变化，写上去等于报了个假尺寸。
 *
 * 太短的（几像素）也跳过，否则数字会和光标小十字叠在一起。
 */
const rayHits = computed(() =>
  cursorRays.value
    .filter((ray) => ray.blocked)
    .map((ray) => ({
      ray,
      length: Math.hypot(ray.to.x - ray.from.x, ray.to.y - ray.from.y),
    }))
    .filter((hit) => hit.length >= screen.value.px(16)),
)

/** 射线末端的短 tick：把"量到哪儿"点出来 */
const cursorRayTicks = computed<RayTick[]>(() => {
  if (!props.showDimensions) return []
  const half = screen.value.px(3.5)
  return rayHits.value.map(({ ray }) => {
    const { to } = ray
    return ray.dir === 'left' || ray.dir === 'right'
      ? { dir: ray.dir, x1: to.x, y1: to.y - half, x2: to.x, y2: to.y + half }
      : { dir: ray.dir, x1: to.x - half, y1: to.y, x2: to.x + half, y2: to.y }
  })
})

/** 距离文字（mm，整数）：射线长度 = 从光标/对象边界到遮挡物的净距 */
const cursorRayLabels = computed<RayLabel[]>(() => {
  if (!props.showDimensions) return []
  const gap = screen.value.px(6)
  return rayHits.value.map(({ ray, length }) => {
    const { to } = ray
    const anchor = RAY_LABEL_ANCHOR[ray.dir]
    const text = `${Math.round(length)}`
    // 文字落在"量到的这一侧空间里"（房间内侧），不要压到墙里
    if (ray.dir === 'left') return { dir: ray.dir, x: to.x + gap, y: to.y - gap, anchor, text }
    if (ray.dir === 'up') return { dir: ray.dir, x: to.x + gap, y: to.y + gap, anchor, text }
    if (ray.dir === 'down') return { dir: ray.dir, x: to.x + gap, y: to.y - gap, anchor, text }
    return { dir: ray.dir, x: to.x - gap, y: to.y - gap, anchor, text }
  })
})

/**
 * 屏幕恒定虚线（单位：屏幕像素）。
 *
 * 只给带 `vector-effect="non-scaling-stroke"` 的元素用：这类元素的
 * `stroke-dasharray` 由浏览器按屏幕像素解释，因此这里**不能**再乘 scale，
 * 否则会得到反向补偿（缩小视图虚线变长直至整条实线、放大变成点线）。
 */
function dash(visible: number, gap: number): string {
  return screen.value.dash(visible, gap)
}

function formatMm(value: number): string {
  return `${Math.round(value)} mm`
}

/** 两个轴对齐矩形之间的净距（同一层里最近的一对边）。 */
function gapBetween(a: Rect, b: Rect): { gap: number; from: Point; to: Point } | null {
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  if (overlapY > 0) {
    const y = Math.max(a.y, b.y) + overlapY / 2
    if (b.x >= a.x + a.w)
      return { gap: b.x - (a.x + a.w), from: { x: a.x + a.w, y }, to: { x: b.x, y } }
    if (a.x >= b.x + b.w)
      return { gap: a.x - (b.x + b.w), from: { x: b.x + b.w, y }, to: { x: a.x, y } }
  }
  if (overlapX > 0) {
    const x = Math.max(a.x, b.x) + overlapX / 2
    if (b.y >= a.y + a.h)
      return { gap: b.y - (a.y + a.h), from: { x, y: a.y + a.h }, to: { x, y: b.y } }
    if (a.y >= b.y + b.h)
      return { gap: a.y - (b.y + b.h), from: { x, y: b.y + b.h }, to: { x, y: a.y } }
  }
  return null
}

/** 点到矩形的最近点（用于"设备到墙"的测量端点）。 */
function closestOnRect(rect: Rect, point: Point): Point {
  return {
    x: Math.min(Math.max(point.x, rect.x), rect.x + rect.w),
    y: Math.min(Math.max(point.y, rect.y), rect.y + rect.h),
  }
}

/**
 * 设施净距标注：与墙体尺寸共用同一套工程标注图元（尺寸线 + 延长线 + 箭头 +
 * 文字），只是换成橙色并放到不同的偏移层。
 *
 * 覆盖三类（对应 plan §4）：
 * - 门窗预览：到左右墙角、到相邻洞口（沿墙）；
 * - 矩形预览（柱/设备/禁布）：到最近墙；
 * - 选中项：到最近墙 + 到最近邻居的净距。
 */
const distanceDimensions = computed<DimensionGeometry[]>(() => {
  if (!props.showDimensions) return []
  const dims: DimensionGeometry[] = []
  const outline = props.scene.outline
  const centroid = roomCentroid()

  const pushWallRun = (
    key: string,
    start: Point,
    end: Point,
    label: string,
    layer: number,
    toward: Point,
  ): void => {
    if (Math.hypot(end.x - start.x, end.y - start.y) < 50) return
    dims.push(
      linearDimension({
        key,
        start,
        end,
        offset: screen.value.px(16 + layer * 14),
        beyond: screen.value.px(3),
        arrowSize: screen.value.px(5.5),
        textGap: screen.value.px(7),
        label,
        toward,
      }),
    )
  }

  // 1) 门窗预览：沿墙的墙角/洞口净距
  const preview = openingPreview.value
  if (preview) {
    const edge = nearestWallEdge(outline, preview.point)
    if (edge) {
      const edgeStart = outline[edge.index]!
      const edgeEnd = outline[(edge.index + 1) % outline.length]!
      const dir = directionOf(edgeStart, edgeEnd)
      const along = (offsetMm: number): Point => ({
        x: edge.point.x + dir.x * offsetMm,
        y: edge.point.y + dir.y * offsetMm,
      })
      const half = preview.width / 2
      const centerAlong = edge.t * edge.length
      const leftPoint = along(-half)
      const rightPoint = along(half)
      const leftRun = centerAlong - half
      const rightRun = (1 - edge.t) * edge.length - half
      pushWallRun(
        'dist-open-left',
        edgeStart,
        leftPoint,
        `距左角 ${formatMm(leftRun)}`,
        0,
        centroid,
      )
      pushWallRun(
        'dist-open-right',
        rightPoint,
        edgeEnd,
        `距右角 ${formatMm(rightRun)}`,
        1,
        centroid,
      )

      let nearest: { gap: number; start: Point; end: Point; side: -1 | 1 } | null = null
      for (const other of props.scene.openings) {
        const otherEdge = nearestWallEdge(outline, other.point)
        if (!otherEdge || otherEdge.index !== edge.index) continue
        const otherLeft = otherEdge.t * edge.length - other.width / 2
        const otherRight = otherEdge.t * edge.length + other.width / 2
        const currentLeft = centerAlong - half
        const currentRight = centerAlong + half
        if (otherRight <= currentLeft) {
          const gap = currentLeft - otherRight
          if (!nearest || gap < nearest.gap) {
            nearest = { gap, start: along(otherRight - centerAlong), end: leftPoint, side: -1 }
          }
        } else if (otherLeft >= currentRight) {
          const gap = otherLeft - currentRight
          if (!nearest || gap < nearest.gap) {
            nearest = { gap, start: rightPoint, end: along(otherLeft - centerAlong), side: 1 }
          }
        }
      }
      if (nearest) {
        pushWallRun(
          'dist-open-neighbor',
          nearest.start,
          nearest.end,
          `距洞口 ${formatMm(nearest.gap)}`,
          2,
          centroid,
        )
      }
    }
  }

  // 2) 放置预览的墙距改由实时净距标尺（蓝色四向）负责，这里不再重复画

  // 2.5) 双选：X / Y 净距 + 中心距（与校核同用 pairGap / boxOf 口径）
  if (selectedIds.value.length === 2) {
    const [first, second] = selectedIds.value
    const poseA = first ? findPose(first) : null
    const poseB = second ? findPose(second) : null
    if (poseA && poseB) {
      const boxA = boxOf(poseA.rect, poseA.angle)
      const boxB = boxOf(poseB.rect, poseB.angle)
      const centerA = { x: (boxA.minX + boxA.maxX) / 2, y: (boxA.minY + boxA.maxY) / 2 }
      const centerB = { x: (boxB.minX + boxB.maxX) / 2, y: (boxB.minY + boxB.maxY) / 2 }
      const gap = pairGap(
        { id: first!, rect: poseA.rect, rotation: poseA.angle },
        { id: second!, rect: poseB.rect, rotation: poseB.angle },
      )
      const centerLine = { x: (centerA.x + centerB.x) / 2, y: (centerA.y + centerB.y) / 2 }
      if (gap.x > 0.5) {
        const aLeft = boxA.maxX <= boxB.minX
        const left = aLeft ? boxA : boxB
        const right = aLeft ? boxB : boxA
        const overlapLow = Math.max(boxA.minY, boxB.minY)
        const overlapHigh = Math.min(boxA.maxY, boxB.maxY)
        const y = overlapLow <= overlapHigh ? (overlapLow + overlapHigh) / 2 : centerLine.y
        dims.push(
          linearDimension({
            key: 'pair-gap-x',
            start: { x: left.maxX, y },
            end: { x: right.minX, y },
            offset: screen.value.px(18),
            beyond: screen.value.px(3),
            arrowSize: screen.value.px(5),
            textGap: screen.value.px(7),
            label: `水平净距 ${formatMm(gap.x)}`,
            toward: centerLine,
          }),
        )
      }
      if (gap.y > 0.5) {
        const aTop = boxA.maxY <= boxB.minY
        const top = aTop ? boxA : boxB
        const bottom = aTop ? boxB : boxA
        const overlapLow = Math.max(boxA.minX, boxB.minX)
        const overlapHigh = Math.min(boxA.maxX, boxB.maxX)
        const x = overlapLow <= overlapHigh ? (overlapLow + overlapHigh) / 2 : centerLine.x
        dims.push(
          linearDimension({
            key: 'pair-gap-y',
            start: { x, y: top.maxY },
            end: { x, y: bottom.minY },
            offset: screen.value.px(18),
            beyond: screen.value.px(3),
            arrowSize: screen.value.px(5),
            textGap: screen.value.px(7),
            label: `垂直净距 ${formatMm(gap.y)}`,
            toward: centerLine,
          }),
        )
      }
      const centerDistance = Math.hypot(centerB.x - centerA.x, centerB.y - centerA.y)
      if (centerDistance > 1) {
        dims.push(
          linearDimension({
            key: 'pair-center',
            start: centerA,
            end: centerB,
            offset: screen.value.px(26),
            beyond: screen.value.px(2),
            arrowSize: screen.value.px(4.5),
            textGap: screen.value.px(7),
            label: `中心距 ${formatMm(centerDistance)}`,
            toward: centerLine,
          }),
        )
      }
    }
  }

  // 3) 选中项：到最近墙 + 到最近邻居净距（拖动/放置中由红色/蓝色实时标尺接管）
  const selectedRect =
    props.selection && !subjectBox() && drag.value?.type !== 'vertex' && drag.value?.type !== 'edge'
      ? findRect(props.selection)
      : null
  if (selectedRect) {
    const center = {
      x: selectedRect.x + selectedRect.w / 2,
      y: selectedRect.y + selectedRect.h / 2,
    }
    const edge = nearestWallEdge(outline, center)
    if (edge) {
      dims.push(
        linearDimension({
          key: 'dist-selected-wall',
          start: edge.point,
          end: closestOnRect(selectedRect, edge.point),
          offset: screen.value.px(16),
          beyond: screen.value.px(3),
          arrowSize: screen.value.px(5.5),
          textGap: screen.value.px(7),
          label: `距墙 ${formatMm(edge.distance)}`,
          toward: center,
        }),
      )
    }
    let nearestNeighbor: { gap: number; from: Point; to: Point } | null = null
    const others: Rect[] = [
      ...props.scene.equipment.map((item) => item.rect),
      ...props.scene.rows.map((row) => ({ x: row.x, y: row.y, w: row.length, h: row.depth })),
      ...columns.value.map((item) => item.rect),
    ]
    for (const other of others) {
      if (sameRect(other, selectedRect)) continue
      const gap = gapBetween(selectedRect, other)
      if (!gap || gap.gap < 1) continue
      if (!nearestNeighbor || gap.gap < nearestNeighbor.gap) nearestNeighbor = gap
    }
    if (nearestNeighbor && nearestNeighbor.gap <= 6000) {
      dims.push(
        linearDimension({
          key: 'dist-selected-gap',
          start: nearestNeighbor.from,
          end: nearestNeighbor.to,
          offset: screen.value.px(14),
          beyond: screen.value.px(2),
          arrowSize: screen.value.px(4.5),
          textGap: screen.value.px(6),
          label: `净距 ${formatMm(nearestNeighbor.gap)}`,
          toward: center,
        }),
      )
    }
  }

  return dims.slice(0, 12)
})

const previewTrayLength = computed(() => {
  const points = previewTrayPoints.value
  if (!points) return 0
  let length = 0
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(
      points[index]!.x - points[index - 1]!.x,
      points[index]!.y - points[index - 1]!.y,
    )
  }
  return length
})

function nearestVertex(point: Point): { index: number; distance: number } | null {
  let best: { index: number; distance: number } | null = null
  activeOutline.value.forEach((vertex, index) => {
    const distance = Math.hypot(vertex.x - point.x, vertex.y - point.y)
    if (!best || distance < best.distance) best = { index, distance }
  })
  return best
}

function buildWallDimensions(outline: Point[]): CanvasDimension[] {
  if (outline.length < 2) return []
  const centroid = {
    x: outline.reduce((sum, point) => sum + point.x, 0) / outline.length,
    y: outline.reduce((sum, point) => sum + point.y, 0) / outline.length,
  }
  const bounds = bboxOfPoints(outline)
  return outline.map((startPoint, index) => {
    const endPoint = outline[(index + 1) % outline.length]!
    const mid = { x: (startPoint.x + endPoint.x) / 2, y: (startPoint.y + endPoint.y) / 2 }
    const horizontal = Math.abs(endPoint.y - startPoint.y) < 1
    const vertical = Math.abs(endPoint.x - startPoint.x) < 1
    const length = Math.hypot(endPoint.x - startPoint.x, endPoint.y - startPoint.y)
    // 与包围盒某一边重合（长度、位置都对上）：总尺寸已经标过，这里跳过
    const redundant =
      (horizontal &&
        Math.abs(length - bounds.width) < 1 &&
        (Math.abs(startPoint.y - bounds.minY) < 1 || Math.abs(startPoint.y - bounds.maxY) < 1)) ||
      (vertical &&
        Math.abs(length - bounds.height) < 1 &&
        (Math.abs(startPoint.x - bounds.minX) < 1 || Math.abs(startPoint.x - bounds.maxX) < 1))
    return {
      ...linearDimension({
        key: `dim-${index}`,
        start: startPoint,
        end: endPoint,
        // 全部按屏幕像素换算：缩放时标注不会贴到墙上或飘走
        offset: screen.value.px(20),
        beyond: screen.value.px(4),
        arrowSize: screen.value.px(7),
        textGap: screen.value.px(8),
        label: formatLength(length),
        // 参考点放在房间内部：法向朝外
        toward: { x: mid.x + (centroid.x - mid.x), y: mid.y + (centroid.y - mid.y) },
      }),
      redundant,
    }
  })
}

function pointsAttr(points: Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(' ')
}

function legendKeyOf(item: { kind: string; props?: { family?: string } }): string {
  if (item.kind === 'power') return item.props?.family ?? 'rectifier'
  return item.kind
}

function equipmentColor(kind: string, family?: string): string {
  return equipmentFill(kind, family as PowerFamily | undefined)
}

function cableColor(kind: string): string {
  return CABLE_COLORS[kind] ?? '#64748b'
}

function findRect(id: string): Rect | null {
  const equipment = props.scene.equipment.find((item) => item.id === id)
  if (equipment) return equipment.rect
  const row = props.scene.rows.find((item) => item.id === id)
  if (row) return { x: row.x, y: row.y, w: row.length, h: row.depth }
  const stair = props.scene.stairs.find((item) => item.id === id)
  if (stair) return stair.rect
  const manual = props.doc.items.find((item) => item.id === id)
  if (manual && (manual.kind === 'column' || manual.kind === 'keepout')) return manual.rect
  return null
}

function findTray(id: string) {
  return props.scene.trays.find((tray) => tray.id === id)
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
}

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

function worldFromEvent(event: PointerEvent | WheelEvent | MouseEvent): Point {
  const svg = svgRef.value
  if (!svg) return { x: 0, y: 0 }
  const matrix = svg.getScreenCTM()
  if (matrix) {
    const point = svg.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const transformed = point.matrixTransform(matrix.inverse())
    return { x: transformed.x, y: transformed.y }
  }
  const rect = svg.getBoundingClientRect()
  const box = viewRect.value
  return {
    x: box.x + ((event.clientX - rect.left) / Math.max(1, rect.width)) * box.w,
    y: box.y + ((event.clientY - rect.top) / Math.max(1, rect.height)) * box.h,
  }
}

/**
 * 吸附只认**画布上看得见**的东西。
 *
 * 第 4 步之前的机柜、关掉的设备图层、关掉的行带都还在 scene 里但不渲染；
 * 拿它们当靶子，光标会贴到"看不见的线"上——和射线被看不见的东西挡住是同一类错。
 */
function visibleScene(): LayoutScene {
  const equipment = props.showEquipment ? visibleEquipment.value : []
  const rows = props.showRows ? props.scene.rows : []
  if (equipment === props.scene.equipment && rows === props.scene.rows) return props.scene
  return { ...props.scene, equipment, rows }
}

/**
 * 正在拖动的东西不参与吸附：拖动预览不回写文档，它在吸附上下文里一直停在起点。
 * 中心跟手时光标正好落在自己的中线上，不剔除就会被自己吸住、怎么拖都不动。
 */
const NO_DRAG_IDS: ReadonlySet<string> = new Set()
const snapExclude = computed<ReadonlySet<string>>(() => {
  const state = drag.value
  if (state?.type === 'item') return new Set([state.id])
  if (state?.type === 'group') return new Set(state.ids)
  return NO_DRAG_IDS
})

function snapContext(): SnapContext {
  // 以 scene 为准：自动生成的配套/机柜也在里面，否则"已布放的配套"吸不到
  return buildSnapContext(props.doc, visibleScene(), activeLevelId.value, {
    exclude: snapExclude.value,
  })
}

function snapAt(point: Point, event?: { shiftKey?: boolean; altKey?: boolean }): Point {
  if (event?.shiftKey) {
    snapMarker.value = null
    snapKind.value = null
    return { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 }
  }
  const enabled = props.snap !== false && !event?.altKey
  if (!enabled) {
    snapMarker.value = null
    snapKind.value = null
    return { x: Math.round(point.x), y: Math.round(point.y) }
  }
  const radius = Math.max(1, screen.value.px(10))
  const result = snapAxes(snapContext(), point, {
    enabled: true,
    radius,
    // 吸附步长与缩放解耦：始终是用户设定的 snapGrid
    gridStep: snapGrid.value,
  })
  snapMarker.value = result.point
  const kindX = result.x.kind
  const kindY = result.y.kind
  // 标签取"更像对齐线"的那一侧，便于用户知道吸到的是什么
  snapKind.value = kindX && kindX !== 'grid' ? kindX : kindY && kindY !== 'grid' ? kindY : 'grid'
  return result.point
}

function nearestEdge(point: Point): { index: number; point: Point; distance: number } | null {
  const outline = activeOutline.value
  let best: { index: number; point: Point; distance: number } | null = null
  for (let index = 0; index < outline.length; index += 1) {
    const start = outline[index]!
    const end = outline[(index + 1) % outline.length]!
    const dx = end.x - start.x
    const dy = end.y - start.y
    const lengthSquared = dx * dx + dy * dy
    if (lengthSquared < 1e-6) continue
    const t = Math.min(
      1,
      Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
    )
    const projected = { x: start.x + t * dx, y: start.y + t * dy }
    const distance = Math.hypot(point.x - projected.x, point.y - projected.y)
    if (!best || distance < best.distance) best = { index, point: projected, distance }
  }
  return best
}

function constrainDraftPoint(point: Point, free: boolean): Point {
  const last = draftOutline.value[draftOutline.value.length - 1]
  if (!last || free) return point
  const dx = Math.abs(point.x - last.x)
  const dy = Math.abs(point.y - last.y)
  return dx >= dy ? { x: point.x, y: last.y } : { x: last.x, y: point.y }
}

function isNearFirst(point: Point): boolean {
  const first = draftOutline.value[0]
  if (!first) return false
  return Math.hypot(first.x - point.x, first.y - point.y) <= viewRect.value.w / 80
}

function closeOutline(): void {
  if (draftOutline.value.length >= 3) {
    const points = draftOutline.value.map((point) => ({ ...point }))
    if (props.tool === 'draw-room-merge') emit('commit-merge', points)
    else if (props.tool === 'draw-room-cut') emit('commit-cut', points)
    else if (props.tool === 'draw-floor-cut') emit('commit-floor-cut', points)
    else if (props.tool === 'draw-floor-area') emit('commit-floor-area', points)
    else emit('commit-outline', points)
  }
  draftOutline.value = []
}

function closeTray(): void {
  if (draftTray.value.length >= 2) {
    emit(
      'commit-tray',
      draftTray.value.map((point) => ({ ...point })),
    )
  }
  draftTray.value = []
}

function closeAcPipe(): void {
  if (draftTray.value.length >= 2) {
    emit(
      'commit-ac-pipe',
      draftTray.value.map((point) => ({ ...point })),
    )
  }
  draftTray.value = []
}

function onPointerDown(event: PointerEvent): void {
  const element = event.target as Element | null
  const trayPoint = element?.closest('[data-tray-point]')
  const vertex = element?.closest('[data-vertex]')
  const item = element?.closest('[data-id]')
  const edgeElement = element?.closest('[data-edge]')
  const guideElement = element?.closest('[data-guide]')
  const openingElement = element?.closest('[data-opening]')

  if (event.button === 0 && (props.tool === 'measure' || props.tool === 'measure-angle')) {
    const point = snapAt(worldFromEvent(event), event)
    const limit = measureLimit.value
    const next = measurePoints.value.length >= limit ? [] : [...measurePoints.value]
    next.push(point)
    measurePoints.value = next
    event.preventDefault()
    return
  }

  // 格式刷：点谁刷谁（空点 = 退出由页面处理）
  if (event.button === 0 && props.tool === 'format-brush') {
    const targetId =
      item?.getAttribute('data-id') ??
      openingElement?.getAttribute('data-opening') ??
      guideElement?.getAttribute('data-guide') ??
      null
    if (targetId) emit('brush-target', targetId)
    else emit('select', null)
    event.preventDefault()
    return
  }

  if (event.button === 1 || props.tool === 'pan') {
    drag.value = {
      type: 'pan',
      startClient: { x: event.clientX, y: event.clientY },
      startView: { x: panX.value, y: panY.value },
    }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }

  if (trayPoint && props.tool === 'select') {
    const trayId = trayPoint.getAttribute('data-tray-point')
    const index = Number(trayPoint.getAttribute('data-tray-index'))
    const tray = trayId ? findTray(trayId) : undefined
    if (trayId && tray && Number.isFinite(index) && tray.points[index]) {
      drag.value = { type: 'tray-point', id: trayId, index, current: { ...tray.points[index]! } }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (vertex && props.tool === 'select' && props.stage === 'room') {
    const index = Number(vertex.getAttribute('data-vertex'))
    const point = activeOutline.value[index]
    if (point) {
      emit('select', encodeVertex(index))
      drag.value = { type: 'vertex', index, current: { ...point } }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (edgeElement && props.tool === 'select' && props.stage === 'room') {
    const index = Number(edgeElement.getAttribute('data-edge'))
    if (Number.isFinite(index)) {
      emit('select', encodeEdge(index))
      drag.value = { type: 'edge', index, distance: 0 }
      snapMarker.value = null
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (guideElement && props.tool === 'select') {
    const id = guideElement.getAttribute('data-guide')
    if (id) emit('select', id)
    return
  }

  if (openingElement && props.tool === 'select') {
    const id = openingElement.getAttribute('data-opening')
    const opening = id ? props.doc.openings.find((item) => item.id === id) : undefined
    if (id && opening) {
      emit('select', id)
      drag.value = {
        type: 'opening',
        id,
        current: { ...opening.point },
        angle: opening.angle,
        wallEdgeIndex: opening.wallEdgeIndex ?? 0,
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
  }

  if (item && props.tool === 'select') {
    const id = item.getAttribute('data-id')
    if (!id) return
    // Ctrl：切换去留；Shift：并入集合；都不进入拖动
    if (event.ctrlKey || event.metaKey) {
      emit('toggle-select', id)
      event.preventDefault()
      return
    }
    if (event.shiftKey && !isPolygonTool.value) {
      emit('add-select', id)
      event.preventDefault()
      return
    }
    const ids = selectedIds.value
    if (ids.length > 1 && ids.includes(id)) {
      // 整组拖动：保持集合不变，松手一次提交
      cancelLongPress()
      drag.value = {
        type: 'group',
        ids: [...ids],
        startWorld: worldFromEvent(event),
        delta: { x: 0, y: 0 },
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
      return
    }
    emit('select', id)
    // 长按 500ms（未拖动）显示尺寸/净距气泡
    cancelLongPress()
    pressAt = { x: event.clientX, y: event.clientY }
    pressTimer = setTimeout(() => {
      pressTimer = null
      showBubble(id)
    }, 500)
    const rect = findRect(id)
    if (rect) {
      const pose = findPose(id)
      drag.value = {
        type: 'item',
        id,
        pressWorld: worldFromEvent(event),
        anchor: visualCenter(rect, pose?.angle ?? 0, pose?.origin),
        original: { ...rect },
        current: { ...rect },
        armed: false,
      }
      svgRef.value?.setPointerCapture(event.pointerId)
      event.preventDefault()
    }
    return
  }

  const rawPoint = snapAt(worldFromEvent(event), event)
  const point = isPolygonTool.value
    ? constrainDraftPoint(rawPoint, event.shiftKey || !props.ortho)
    : rawPoint
  if (isPolygonTool.value) {
    if (draftOutline.value.length >= 3 && isNearFirst(rawPoint)) {
      closeOutline()
      return
    }
    draftOutline.value = [...draftOutline.value, point]
    return
  }
  if (props.tool === 'draw-guide') {
    const start = draftTray.value[0]
    if (!start) {
      draftTray.value = [point]
      return
    }
    draftTray.value = []
    emit('commit-guide', [start, point])
    return
  }
  if (isRectTool.value) {
    drag.value = { type: 'draw-item', tool: props.tool, start: point, current: point }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }
  if (isOpeningTool.value) {
    const edge = nearestWallEdge(activeOutline.value, rawPoint)
    if (!edge || edge.distance > MAX_OPENING_WALL_DISTANCE) {
      emit('place-rejected', '门窗要贴在墙上（离墙 600 mm 内）')
      return
    }
    const startT = projectOnEdge(activeOutline.value, edge.index, rawPoint).t
    drag.value = {
      type: 'draw-opening',
      kind: OPENING_TOOL_KINDS[props.tool] ?? 'door-single',
      edge,
      startT,
      currentT: startT,
      placement: clampOpeningOnWall(activeOutline.value, edge, props.placement?.width ?? 900),
    }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }
  if (props.tool === 'draw-tray' || props.tool === 'draw-ac-pipe') {
    draftTray.value = [...draftTray.value, point]
    return
  }
  if (props.tool.startsWith('place-')) {
    emit('place', props.tool, point)
    return
  }
  if (props.tool === 'select') {
    // 空白处按下：拖框多选；松手时位移太小按"点空白清空"处理
    const start = worldFromEvent(event)
    drag.value = { type: 'box', start, current: start }
    svgRef.value?.setPointerCapture(event.pointerId)
    event.preventDefault()
    return
  }
  emit('select', null)
}

function onPointerMove(event: PointerEvent): void {
  // 长按判定：指针移动超过 4px 即视为拖动，取消气泡
  if (
    pressTimer &&
    pressAt &&
    Math.hypot(event.clientX - pressAt.x, event.clientY - pressAt.y) > 4
  ) {
    cancelLongPress()
  }
  const world = worldFromEvent(event)
  const snapped = snapAt(world, event)
  const preview =
    isPolygonTool.value && draftOutline.value.length
      ? constrainDraftPoint(snapped, event.shiftKey || !props.ortho)
      : snapped
  emit('cursor', preview)
  hoverPoint.value = preview
  const state = drag.value
  if (!state) return

  if (state.type === 'pan') {
    snapMarker.value = null
    const scaleValue =
      viewRect.value.w / Math.max(1, svgRef.value?.getBoundingClientRect().width ?? 1)
    panX.value = state.startView.x - (event.clientX - state.startClient.x) * scaleValue
    panY.value = state.startView.y - (event.clientY - state.startClient.y) * scaleValue
    return
  }
  if (state.type === 'item') {
    // 起步阈值：位移还在 4 屏幕像素内就当"点选"，不把图元挪到光标中心；
    // 越过阈值后光标 = 图元中心（与放置新物品同一口径）。
    if (!state.armed) {
      if (
        Math.hypot(world.x - state.pressWorld.x, world.y - state.pressWorld.y) < screen.value.px(4)
      ) {
        return
      }
      state.armed = true
    }
    const point = snapAt(world, event)
    state.current = rectCenteredAt(state.original, point, state.anchor)
    return
  }
  if (state.type === 'group') {
    const point = snapAt(world, event)
    state.delta = {
      x: point.x - state.startWorld.x,
      y: point.y - state.startWorld.y,
    }
    return
  }
  if (state.type === 'box') {
    state.current = world
    return
  }
  if (state.type === 'vertex') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'edge') {
    const raw = distanceAlongNormal(activeOutline.value, state.index, world)
    const grid = snapGrid.value
    const snapped =
      props.snap !== false && !event.altKey && grid > 0 ? Math.round(raw / grid) * grid : raw
    state.distance = snapped
    return
  }
  if (state.type === 'tray-point') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'draw-item') {
    state.current = snapAt(world, event)
    return
  }
  if (state.type === 'draw-opening') {
    const t = projectOnEdge(activeOutline.value, state.edge.index, world).t
    state.currentT = t
    state.placement = openingFromSpan(activeOutline.value, state.edge, state.startT, t)
    return
  }
  if (state.type === 'opening') {
    const edge = nearestWallEdge(activeOutline.value, world)
    if (edge) {
      state.current = { x: edge.point.x, y: edge.point.y }
      state.angle = edge.angle
      state.wallEdgeIndex = edge.index
    }
  }
}

function onPointerUp(event: PointerEvent): void {
  cancelLongPress()
  const state = drag.value
  drag.value = null
  snapMarker.value = null
  snapKind.value = null
  try {
    svgRef.value?.releasePointerCapture(event.pointerId)
  } catch {
    // 指针已释放或未捕获时忽略
  }
  if (!state) return
  if (state.type === 'item') {
    if (!sameRect(state.original, state.current)) emit('commit-move', state.id, state.current)
  } else if (state.type === 'group') {
    if (Math.abs(state.delta.x) > 0.5 || Math.abs(state.delta.y) > 0.5) {
      emit('commit-move-many', state.ids, state.delta.x, state.delta.y)
    }
  } else if (state.type === 'box') {
    const x = Math.min(state.start.x, state.current.x)
    const y = Math.min(state.start.y, state.current.y)
    const w = Math.abs(state.current.x - state.start.x)
    const h = Math.abs(state.current.y - state.start.y)
    if (w >= screen.value.px(4) && h >= screen.value.px(4)) {
      emit('select-box', { x, y, w, h })
    } else {
      emit('select', null)
    }
  } else if (state.type === 'vertex') {
    const original = activeOutline.value[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-vertex', state.index, state.current)
    }
  } else if (state.type === 'edge') {
    if (Math.abs(state.distance) > 0.5) {
      const result = stretchEdge(activeOutline.value, state.index, state.distance)
      if (!result.ok) {
        emit('place-rejected', result.reason ?? '这样拖不动这条边')
        return
      }
      emit('commit-edge', { index: state.index, outline: result.outline })
    }
  } else if (state.type === 'tray-point') {
    const tray = findTray(state.id)
    const original = tray?.points[state.index]
    if (original && !samePoint(original, state.current)) {
      emit('commit-tray-point', state.id, state.index, state.current)
    }
  } else if (state.type === 'opening') {
    const opening = props.doc.openings.find((item) => item.id === state.id)
    if (
      opening &&
      (!samePoint(opening.point, state.current) || Math.abs(opening.angle - state.angle) > 1e-6)
    ) {
      emit('commit-opening', state.id, state.current, state.angle, state.wallEdgeIndex)
    }
  } else if (state.type === 'draw-item') {
    const rect = normalizeRect(state.start, state.current)
    if (rect.w < 100 || rect.h < 100) {
      emit('place', state.tool, state.start)
    } else {
      emit('place-rect', state.tool, rect)
    }
  } else if (state.type === 'draw-opening') {
    const span = Math.abs(state.currentT - state.startT) * state.edge.length
    const payload =
      span >= 100
        ? state.placement
        : clampOpeningOnWall(activeOutline.value, state.edge, props.placement?.width ?? 900)
    if (!payload.valid) {
      emit('place-rejected', '洞宽不足或墙段太短，换个位置')
      return
    }
    emit('place-opening', {
      kind: state.kind,
      point: payload.point,
      angle: payload.angle,
      wallEdgeIndex: payload.wallEdgeIndex,
      width: payload.width,
    })
  }
}

function onPointerLeave(): void {
  hoverPoint.value = null
  cancelLongPress()
}

function onDoubleClick(event: MouseEvent): void {
  if (isPolygonTool.value) {
    closeOutline()
    return
  }
  if (props.tool === 'draw-tray') {
    closeTray()
    return
  }
  if (props.tool === 'draw-ac-pipe') {
    closeAcPipe()
    return
  }
  if (props.tool !== 'select' || props.stage !== 'room') return
  const world = worldFromEvent(event)
  const vertex = nearestVertex(world)
  if (vertex && vertex.distance <= vertexHitRadius.value) {
    emit('delete-vertex', vertex.index)
    return
  }
  const edge = nearestEdge(world)
  if (!edge || edge.distance > viewRect.value.w / 100) return
  const endpoints = [
    activeOutline.value[edge.index]!,
    activeOutline.value[(edge.index + 1) % activeOutline.value.length]!,
  ]
  if (
    endpoints.some(
      (endpoint) => Math.hypot(endpoint.x - edge.point.x, endpoint.y - edge.point.y) < 300,
    )
  ) {
    return
  }
  emit('insert-vertex', edge.index, snapAt(edge.point, event))
}

function onWheel(event: WheelEvent): void {
  const world = worldFromEvent(event)
  const factor = Math.exp(-event.deltaY * 0.0012)
  viewport.zoomAtWorld(world, factor)
}

/** 重新冻结内容范围（点"适应"、切楼层、换文档、首次挂载时调用）。 */
function freezeBase(): void {
  contentBox.value = contentBoxFromScene()
}

function fit(): void {
  freezeBase()
  viewport.reset()
}

function zoomBy(factor: number): void {
  viewport.zoomBy(factor)
}

/** 直接距离输入：以最后一点为基准，沿当前鼠标方向（正交开启时吸附主轴）落下一段实测长度。 */
function commitTypedSegment(): void {
  const length = Number.parseFloat(typedLength.value)
  typedLength.value = ''
  if (!Number.isFinite(length) || length <= 0) return
  const polygon = isPolygonTool.value
  const points = polygon ? draftOutline.value : draftTray.value
  const last = points[points.length - 1]
  if (!last) return
  const target = hoverPoint.value ?? last
  let dx = target.x - last.x
  let dy = target.y - last.y
  if (props.ortho) {
    if (Math.abs(dx) >= Math.abs(dy)) dy = 0
    else dx = 0
  }
  const distance = Math.hypot(dx, dy)
  if (distance < 1e-6) return
  const next = {
    x: Math.round(last.x + (dx / distance) * length),
    y: Math.round(last.y + (dy / distance) * length),
  }
  if (polygon) draftOutline.value = [...draftOutline.value, next]
  else draftTray.value = [...draftTray.value, next]
}

function onKeyDown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  const drawingChain = isPolygonTool.value || props.tool === 'draw-tray'
  // 直接距离输入：绘制中敲数字（支持小数点），回车按该长度落下一段
  if (
    drawingChain &&
    /^[0-9.]$/.test(event.key) &&
    (draftOutline.value.length || draftTray.value.length)
  ) {
    event.preventDefault()
    typedLength.value = `${typedLength.value}${event.key}`.slice(0, 8)
    return
  }
  if (drawingChain && event.key === 'Backspace' && typedLength.value) {
    event.preventDefault()
    typedLength.value = typedLength.value.slice(0, -1)
    return
  }
  if (event.key === 'Escape') {
    typedLength.value = ''
    draftOutline.value = []
    drag.value = null
    snapMarker.value = null
    measurePoints.value = []
    return
  }
  if (event.key === 'Enter') {
    if (drawingChain && typedLength.value) {
      event.preventDefault()
      commitTypedSegment()
      return
    }
    if (isPolygonTool.value) closeOutline()
    if (props.tool === 'draw-tray') closeTray()
    if (props.tool === 'draw-ac-pipe') closeAcPipe()
    return
  }
  if (event.key === 'Backspace' && isPolygonTool.value && draftOutline.value.length) {
    draftOutline.value = draftOutline.value.slice(0, -1)
    event.preventDefault()
    return
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    emit('delete-selection')
  }
}

watch(
  () => props.tool,
  () => {
    typedLength.value = ''
    draftOutline.value = []
    draftTray.value = []
    drag.value = null
    measurePoints.value = []
  },
)

/** 图例点击：命中的图元闪烁两下（同键连点也重播）。 */
watch(
  () => props.flash,
  (value) => {
    if (!value) return
    const root = svgRef.value
    if (!root) return
    const nodes = Array.from(root.querySelectorAll<SVGElement>(`[data-legend="${value.key}"]`))
    for (const node of nodes) {
      node.classList.remove('is-flashing')
      void node.getBoundingClientRect()
      node.classList.add('is-flashing')
      window.setTimeout(() => node.classList.remove('is-flashing'), 1000)
    }
  },
  { deep: true },
)

let resizeObserver: ResizeObserver | null = null

function measureCanvas(): void {
  const element = rootRef.value
  if (!element) return
  canvasSize.value = {
    w: element.clientWidth,
    h: element.clientHeight,
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  measureCanvas()
  freezeBase()
  if (typeof ResizeObserver !== 'undefined' && rootRef.value) {
    // 只重新量尺寸：基准由 withAspect 按新宽高比扩展，zoom/pan 与内容中心都不动
    resizeObserver = new ResizeObserver(() => measureCanvas())
    resizeObserver.observe(rootRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  resizeObserver?.disconnect()
  resizeObserver = null
})

defineExpose({ fit, zoomBy, flashNudge })
</script>

<style scoped>
.room-canvas {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--color-base-300);
  border-radius: 0.35rem;
  background: #ffffff;
}

.room-svg {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  min-height: 0;
  touch-action: none;
  user-select: none;
  cursor: default;
}

.room-fill {
  fill: #fbfaf6;
  stroke: none;
}

.floor-fill {
  fill: rgb(148 163 184 / 22%);
  stroke: none;
}

.floor-line {
  stroke: rgb(100 116 139 / 45%);
  stroke-width: 1;
}

.floor-cut {
  fill: rgb(248 250 252 / 60%);
  stroke: rgb(148 163 184 / 80%);
  stroke-width: 1;
}

/* 图例点击后的闪烁 */
@keyframes legend-blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.12;
  }
}

[data-legend].is-flashing {
  animation: legend-blink 380ms ease-in-out 2;
}

/* 空调冷媒铜管：透明命中层 + 液管实线 + 气管虚线 */
.ac-pipe-hit {
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
  cursor: pointer;
}

.ac-pipe.is-selected .ac-pipe-liquid {
  stroke-width: 3;
  stroke: #b45309;
}

.ac-pipe.is-selected .ac-pipe-hit {
  stroke: rgb(180 83 9 / 18%);
}

.ac-pipe-liquid {
  stroke: #0f766e;
  stroke-width: 1.6;
  pointer-events: none;
}

.ac-pipe-gas {
  stroke: #14b8a6;
  stroke-width: 1.2;
  pointer-events: none;
}

.ac-pipe-label {
  fill: #0f766e;
  font-weight: 600;
}

.room-hole-fill {
  fill: #ffffff;
  stroke: none;
}

.room-wall {
  fill: #d7d2c8;
  stroke: #374151;
  stroke-width: 0.8;
}

.room-wall-thin {
  stroke: #374151;
}

.room-inner-line {
  stroke: #374151;
  stroke-width: 0.9;
  opacity: 0.9;
}

.guide-line {
  stroke: #22a06b;
  stroke-width: 1;
  stroke-dasharray: 6 4;
  opacity: 0.75;
}

.guide-line.is-selected {
  stroke: #2563eb;
  stroke-width: 2;
}

.north-ring {
  fill: rgb(255 255 255 / 72%);
  stroke: #334155;
  stroke-width: 1.1;
  cursor: pointer;
}

.north-ring:hover {
  stroke: var(--color-primary, #2563eb);
}

.north-needle {
  fill: #b91c1c;
}

.north-needle-back {
  fill: #e5e7eb;
  stroke: #334155;
  stroke-width: 0.8;
}

.north-label {
  font-weight: 700;
  fill: #334155;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 3;
  stroke-linejoin: round;
}

.measure-line {
  stroke: #0f766e;
  stroke-width: 1;
  stroke-dasharray: 6 4;
  opacity: 0.9;
}

.measure-arc {
  stroke: #0f766e;
  stroke-width: 1.2;
  opacity: 0.95;
}

.measure-line.is-preview,
.measure-arc.is-preview {
  opacity: 0.6;
  stroke-dasharray: 5 4;
}

.measure-text.is-preview {
  fill: #0d9488;
  opacity: 0.9;
}

.measure-point {
  fill: #ffffff;
  stroke: #0f766e;
  stroke-width: 1.4;
}

.measure-text {
  font-weight: 600;
  fill: #0f766e;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 3;
  stroke-linejoin: round;
  pointer-events: none;
}

.angle-arc {
  stroke: #0f766e;
  stroke-width: 1.1;
  opacity: 0.9;
}

.angle-text {
  font-weight: 600;
  fill: #0f766e;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-linejoin: round;
  pointer-events: none;
}

.snap-box {
  fill: rgba(37, 99, 235, 0.15);
  stroke: #2563eb;
  stroke-width: 1.4;
}

.snap-label {
  font-size: 140px;
  fill: #1d4ed8;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 40px;
  pointer-events: none;
}

/* 十字光标：中心小十字始终可见，四条射线被墙/设备挡住即止 */
.crosshair-ray {
  stroke: #475569;
  stroke-width: 0.9;
  opacity: 1;
}

/* 射线末端的测点短 tick（被墙/实体挡住的那个点） */
.crosshair-tick {
  stroke: #475569;
  stroke-width: 1.1;
}

/* 十字光标上的距离读数：白底光晕，压线也读得清 */
.crosshair-label {
  fill: #1f2937;
  font-family: var(--font-mono);
  font-weight: 600;
  paint-order: stroke;
  stroke: #ffffff;
  pointer-events: none;
}

.crosshair-arm {
  stroke: #1d4ed8;
  stroke-width: 1.1;
}

.crosshair-dot {
  fill: #2563eb;
  opacity: 0.9;
}

.tool-pan .room-svg {
  cursor: grab;
}

.is-panning .room-svg {
  cursor: grabbing;
}

/* 鼠标图标（同 DC）：选择=箭头，手型=抓手，其余创建/绘制类=十字（系统光标） */
.room-canvas:not(.tool-select):not(.tool-pan):not(.is-panning) .room-svg {
  cursor: crosshair;
}

.grid-line {
  stroke: #e5e7eb;
  stroke-width: 0.6;
}

.grid-major {
  stroke: #d1d5db;
  stroke-width: 0.9;
}

/* 逐轴对齐参考线：与网格区分开，贯穿画布的细虚线 */

/* 直接距离输入的实时读数 */
.typed-length text {
  font-family: var(--font-mono);
  font-size: 220px;
  font-weight: 600;
  fill: #e0533a;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 40px;
}

/* 长按 / 微调气泡 */
.item-bubble text {
  font-family: var(--font-mono);
  font-size: 190px;
  font-weight: 600;
  text-anchor: middle;
  fill: #1f2937;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 46px;
}

.room-outline {
  fill: #fbfaf6;
  stroke: #374151;
  stroke-width: 2.5;
}

.dim-text {
  font-size: 240px;
  font-weight: 600;
  fill: #475569;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 56px;
  stroke-linejoin: round;
  pointer-events: none;
}

.dim-text.live {
  fill: #2563eb;
}

.dim-text.is-scale {
  font-size: 220px;
  fill: #334155;
}

.scale-line {
  stroke: #334155;
  stroke-width: 1.2;
  opacity: 0.85;
}

.keepout-rect {
  fill: #f3f4f6;
  stroke: #9ca3af;
  stroke-width: 1;
  stroke-dasharray: 6 4;
}

.row-rect {
  fill: transparent;
  stroke: #94a3b8;
  stroke-width: 1;
  stroke-dasharray: 5 4;
}

.row-band.is-selected .row-rect {
  stroke: #2563eb;
  stroke-width: 2;
}

.row-label {
  font-size: 180px;
  font-weight: 700;
  fill: #64748b;
  pointer-events: none;
}

.slot {
  stroke: #cbd5e1;
  stroke-width: 0.5;
}

.slot-free {
  fill: transparent;
}

.slot-blocked {
  fill: #e5e7eb;
}

.slot-locked {
  fill: #bfdbfe;
}

.slot-auto {
  fill: transparent;
}

.column-rect {
  fill: #8b8b8b;
  stroke: #4b5563;
  stroke-width: 1.5;
}

.column-rect.is-selected {
  stroke: #2563eb;
}

.stair-rect {
  fill: #eef2ff;
  stroke: #4f46e5;
  stroke-width: 1.4;
}

.stair.is-selected .stair-rect {
  stroke: #2563eb;
  stroke-width: 2.4;
}

.stair-line {
  stroke: #6366f1;
  stroke-width: 0.8;
  opacity: 0.7;
}

.stair-label {
  font-size: 150px;
  fill: #3730a3;
  pointer-events: none;
}

.opening-marker {
  fill: #ffffff;
  stroke: #b45309;
  stroke-width: 1.6;
}

.opening-window .opening-marker {
  stroke: #0369a1;
}

.opening-feeder-window .opening-marker {
  stroke: #b91c1c;
  /* 屏幕恒定：60/40 在这个语境下是一整段长划线，读不出"洞"的虚线语义 */
  stroke-dasharray: 8 5;
}

.opening.is-selected .opening-marker {
  fill: #fef3c7;
  stroke-width: 2.6;
}

.opening-hit {
  fill: transparent;
  pointer-events: all;
  cursor: grab;
}

.opening-label {
  font-size: 130px;
  fill: #92400e;
  pointer-events: none;
}

.preview-opening {
  fill: rgba(37, 99, 235, 0.12);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-opening.is-invalid {
  fill: rgba(220, 38, 38, 0.1);
  stroke: #dc2626;
  stroke-dasharray: 6 4;
}

.preview-label.is-invalid {
  fill: #dc2626;
}

.equipment-rect {
  stroke: #374151;
  stroke-width: 1.1;
}

.row-band.is-stale,
.equipment.is-stale,
.tray.is-stale {
  opacity: 0.5;
}

.row-band.is-dragging,
.equipment.is-dragging {
  opacity: 0.35;
}

.equipment.is-locked .equipment-rect {
  stroke-width: 2;
}

.equipment.is-selected .equipment-rect {
  stroke: #2563eb;
  stroke-width: 2.6;
}

.equipment.is-outside .equipment-rect {
  stroke: #dc2626;
  stroke-width: 2.6;
}

.equipment.is-changed .equipment-rect {
  animation: changed-pulse 0.8s ease-in-out 2;
}

.equipment-label {
  font-size: 150px;
  fill: #111827;
  pointer-events: none;
}

.feeder-label {
  fill: #b91c1c;
  font-size: 130px;
}

.lock-dot {
  fill: #2563eb;
  stroke: #ffffff;
  stroke-width: 1;
}

.tray-line {
  stroke: #b08968;
  opacity: 0.8;
}

.tray.is-selected .tray-line {
  stroke: #2563eb;
  opacity: 1;
}

.tray.is-outside .tray-line {
  stroke: #dc2626;
}

.selection-rect {
  fill: none;
  stroke: #2563eb;
  stroke-width: 2;
  stroke-dasharray: 8 5;
}

.selection-rect.is-primary {
  stroke-width: 2.8;
  stroke-dasharray: none;
}

.selection-rect.is-group {
  stroke: #0ea5e9;
  stroke-width: 1.6;
}

.select-box {
  fill: rgba(37, 99, 235, 0.08);
  stroke: #2563eb;
  stroke-width: 1.2;
  stroke-dasharray: 6 4;
}

.vertex-hit {
  fill: transparent;
  pointer-events: all;
  cursor: grab;
}

.edge-hit {
  stroke: transparent;
  fill: none;
  pointer-events: stroke;
}

.edge-hit:hover {
  stroke: rgb(37 99 235 / 0.25);
}

.edge-active {
  stroke: #2563eb;
  stroke-width: 2.4;
  opacity: 0.9;
}

.preview-outline {
  fill: rgba(37, 99, 235, 0.08);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-handle {
  fill: rgba(37, 99, 235, 0.18);
  stroke: #1d4ed8;
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}

.preview-rect {
  fill: rgba(37, 99, 235, 0.12);
  stroke: #2563eb;
  stroke-width: 1.8;
  stroke-dasharray: 8 5;
}

.preview-label {
  fill: #1d4ed8;
  font-size: 220px;
  font-weight: 600;
  paint-order: stroke;
  stroke: #ffffff;
  stroke-width: 60px;
}

.preview-tray-line {
  stroke: #2563eb;
  /* 屏幕恒定：该元素带 non-scaling-stroke，宽度按屏幕像素而不是世界单位 */
  stroke-width: 2.5;
  stroke-dasharray: 10 6;
}

.handle {
  fill: #ffffff;
  stroke: #2563eb;
  stroke-width: 1.5;
  cursor: pointer;
}

.vertex-handle {
  fill: #ffffff;
}

.vertex-handle:hover,
.vertex-handle.is-active,
.vertex-handle.is-selected {
  fill: #2563eb;
}

.vertex-handle.is-selected {
  stroke: #1d4ed8;
  stroke-width: 2.4;
}

.tray-handle {
  fill: #ffffff;
}

.draft-line {
  stroke: #2563eb;
  stroke-width: 2;
  stroke-dasharray: 6 4;
}

.draft-handle {
  fill: #dbeafe;
}

.canvas-hint {
  position: absolute;
  left: 0.6rem;
  bottom: 0.5rem;
  max-width: calc(100% - 1.2rem);
  padding: 0.2rem 0.45rem;
  font-size: 10px;
  color: #64748b;
  background: rgb(255 255 255 / 0.86);
  border: 1px solid #e5e7eb;
  border-radius: 0.25rem;
  pointer-events: none;
}

@keyframes changed-pulse {
  0%,
  100% {
    fill-opacity: 1;
  }
  50% {
    fill-opacity: 0.35;
  }
}
</style>
