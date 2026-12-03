import {
  Component,
  input,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

/**
 * CanvasViewerComponent — 双图对比画布
 *
 * 核心功能：
 * 1. 左侧原图 + 右侧掩码叠加图
 * 2. 鼠标滚轮缩放（两图联动）
 * 3. 拖拽平移（两图联动）
 * 4. 支持亮度/对比度调节（通过 CSS filter）
 */
@Component({
  selector: 'app-canvas-viewer',
  standalone: true,
  imports: [CommonModule, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <header class="review-panel-heading">
      <h2 id="preview-title"><mat-icon>image</mat-icon> {{ title() }}</h2>
      <div class="viewer-controls" role="group" aria-label="缩放图像">
        <button mat-icon-button matTooltip="放大" aria-label="放大" (click)="zoomIn()">
          <mat-icon>zoom_in</mat-icon>
        </button>
        <button mat-icon-button matTooltip="缩小" aria-label="缩小" (click)="zoomOut()">
          <mat-icon>zoom_out</mat-icon>
        </button>
        <button mat-icon-button matTooltip="重置视图" aria-label="重置视图" (click)="resetView()">
          <mat-icon>fit_screen</mat-icon>
        </button>
        <span class="zoom-label">{{ zoomPercent() }}%</span>
      </div>
    </header>

    <div class="canvas-area" [class.comparison]="hasMask()"
         [style.--image-ratio]="imageRatio()"
         (wheel)="onWheel($event)"
         (mousedown)="onMouseDown($event)"
         (mousemove)="onMouseMove($event)"
         (mouseup)="onMouseUp()"
         (mouseleave)="onMouseUp()">
      <div class="image-panel">
        @if (hasMask()) {
          <div class="panel-label">原始图像</div>
        }
        <div class="image-stage">
          <div class="image-wrapper" [style.transform]="transformStyle()">
            <img [src]="originalImageUrl()" [style.filter]="filterStyle()" [alt]="title()"
                 (load)="setImageRatio($event)" draggable="false" />
          </div>
        </div>
      </div>

      @if (hasMask()) {
        <div class="image-panel">
          <div class="panel-label">区域定位结果</div>
          <div class="image-stage">
            <div class="image-wrapper" [style.transform]="transformStyle()">
              <img [src]="originalImageUrl()" [style.filter]="filterStyle()"
                   alt="原始图像底层" draggable="false" />
              <img [src]="maskImageUrl()" class="mask-overlay" [style.opacity]="maskOpacity()"
                   alt="SAM/LoRA 掩码" draggable="false" />
            </div>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }

    .viewer-controls {
      display: flex;
      align-items: center;
      color: var(--review-muted);

      button {
        color: var(--review-muted);
        width: 40px;
        height: 44px;
        padding: 8px;
      }

      .zoom-label {
        margin-left: 4px;
        min-width: 4ch;
        font-size: 0.8125rem;
        font-variant-numeric: tabular-nums;
      }
    }

    .canvas-area {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      background: var(--review-stage);
      cursor: grab;
      user-select: none;

      &:active { cursor: grabbing; }
      &.comparison { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    .image-panel + .image-panel {
      border-left: 1px solid var(--review-border);
    }

    .panel-label {
      padding: 7px 12px;
      border-bottom: 1px solid var(--review-border);
      color: var(--review-muted);
      font-size: 0.8125rem;
    }

    .image-stage {
      display: grid;
      place-items: center;
      height: var(--review-stage-height);
      padding: var(--review-stage-padding);
      overflow: hidden;
    }

    .image-wrapper {
      position: relative;
      width: min(100%, calc((var(--review-stage-height) - 2 * var(--review-stage-padding)) * var(--image-ratio)));
      aspect-ratio: var(--image-ratio);

      img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }

    .mask-overlay {
      position: absolute;
      inset: 0;
      mix-blend-mode: multiply;
      pointer-events: none;
    }

    @media (max-width: 600px) {
      .canvas-area.comparison { grid-template-columns: minmax(0, 1fr); }
      .image-panel + .image-panel {
        border-left: 0;
        border-top: 1px solid var(--review-border);
      }
    }
  `],
})
export class CanvasViewerComponent {
  title = input('原图预览');
  /** 原图 URL */
  originalImageUrl = input('');
  /** 掩码图 URL */
  maskImageUrl = input('');
  /** 是否有掩码 */
  hasMask = input(true);
  /** 亮度 0~200 */
  brightness = input(100);
  /** 对比度 0~200 */
  contrast = input(100);

  // 缩放与平移状态
  readonly imageRatio = signal(1);
  private _scale = signal(1);
  private _translateX = signal(0);
  private _translateY = signal(0);
  private _maskOpacity = signal(0.6);

  // 拖拽状态
  private isPanning = false;
  private startX = 0;
  private startY = 0;
  private startTranslateX = 0;
  private startTranslateY = 0;

  /** 缩放百分比显示 */
  zoomPercent = computed(() => Math.round(this._scale() * 100));

  /** CSS transform 字符串 — 两张图共享同一个变换 */
  transformStyle = computed(
    () => `translate(${this._translateX()}px, ${this._translateY()}px) scale(${this._scale()})`
  );

  /** CSS filter 字符串 — 亮度/对比度调节 */
  filterStyle = computed(
    () => this.brightness() === 100 && this.contrast() === 100
      ? null
      : `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`
  );

  /** 掩码透明度 */
  maskOpacity = this._maskOpacity.asReadonly();

  setImageRatio(event: Event): void {
    const image = event.target as HTMLImageElement;
    if (image.naturalHeight) this.imageRatio.set(image.naturalWidth / image.naturalHeight);
  }

  /** 滚轮缩放 */
  onWheel(event: WheelEvent): void {
    // 结果栏在窄屏位于画布下方，普通滚轮应滚动页面。
    if (window.matchMedia('(max-width: 950px)').matches && !event.ctrlKey) return;
    event.preventDefault();
    // 触控板会连续发送大量小 delta；按实际 delta 做平滑指数缩放，
    // 并限制单次变化，避免双指缩放瞬间跳到极值。
    const delta = Math.max(-40, Math.min(40, event.deltaY));
    const factor = Math.exp(-delta * 0.0025);
    const newScale = Math.max(0.25, Math.min(4, this._scale() * factor));
    this._scale.set(newScale);
  }

  /** 拖拽开始 */
  onMouseDown(event: MouseEvent): void {
    this.isPanning = true;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.startTranslateX = this._translateX();
    this.startTranslateY = this._translateY();
  }

  /** 拖拽移动 */
  onMouseMove(event: MouseEvent): void {
    if (!this.isPanning) return;
    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    this._translateX.set(this.startTranslateX + dx);
    this._translateY.set(this.startTranslateY + dy);
  }

  /** 拖拽结束 */
  onMouseUp(): void {
    this.isPanning = false;
  }

  /** 放大按钮 */
  zoomIn(): void {
    this._scale.update((s) => Math.min(4, s * 1.15));
  }

  /** 缩小按钮 */
  zoomOut(): void {
    this._scale.update((s) => Math.max(0.25, s / 1.15));
  }

  /** 重置视图 */
  resetView(): void {
    this._scale.set(1);
    this._translateX.set(0);
    this._translateY.set(0);
  }

  /** 外部调节掩码透明度 */
  setMaskOpacity(value: number): void {
    this._maskOpacity.set(value);
  }
}
