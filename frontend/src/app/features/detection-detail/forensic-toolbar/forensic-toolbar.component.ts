import { Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatSliderModule } from '@angular/material/slider';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FormsModule } from '@angular/forms';

/**
 * ForensicToolbarComponent — 法医工具箱
 *
 * 提供实时调节图像的：
 * - 亮度 (Brightness)
 * - 对比度 (Contrast)
 * - 掩码透明度 (Mask Opacity)，仅在 hasMask 为 true 时显示
 */
@Component({
  selector: 'app-forensic-toolbar',
  standalone: true,
  imports: [CommonModule, MatSliderModule, MatIconModule, MatButtonModule, FormsModule],
  template: `
    <div>
      <!-- 亮度 -->
      <div class="slider-group">
        <label>
          <mat-icon>brightness_6</mat-icon>
          亮度
          <span class="value">{{ brightness() }}%</span>
        </label>
        <mat-slider min="0" max="200" step="1" [discrete]="true">
          <input matSliderThumb aria-label="亮度" [ngModel]="brightness()" (ngModelChange)="onBrightnessChange($event)" />
        </mat-slider>
      </div>

      <!-- 对比度 -->
      <div class="slider-group">
        <label>
          <mat-icon>contrast</mat-icon>
          对比度
          <span class="value">{{ contrast() }}%</span>
        </label>
        <mat-slider min="0" max="200" step="1" [discrete]="true">
          <input matSliderThumb aria-label="对比度" [ngModel]="contrast()" (ngModelChange)="onContrastChange($event)" />
        </mat-slider>
      </div>

      <!-- 掩码透明度（仅在有掩码时显示） -->
      @if (hasMask) {
        <div class="slider-group">
          <label>
            <mat-icon>layers</mat-icon>
            掩码透明度
            <span class="value">{{ maskOpacityPercent() }}%</span>
          </label>
          <mat-slider min="0" max="100" step="1" [discrete]="true">
            <input matSliderThumb aria-label="掩码透明度" [ngModel]="maskOpacityPercent()" (ngModelChange)="onMaskOpacityChange($event)" />
          </mat-slider>
        </div>
      }

      <!-- 重置按钮 -->
      <button mat-stroked-button class="reset-btn" (click)="resetAll()">
        <mat-icon>restart_alt</mat-icon>
        重置全部
      </button>
    </div>
  `,
  styles: [`
    .slider-group {
      margin-bottom: 16px;

      label {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.82rem;
        color: var(--review-muted);
        margin-bottom: 4px;

        .value {
          margin-left: auto;
          font-weight: 500;
          color: var(--mat-sys-primary);
        }

        mat-icon {
          font-size: 18px;
          width: 18px;
          height: 18px;
        }
      }

      mat-slider {
        width: 100%;
      }
    }

    .reset-btn {
      width: 100%;
      margin-top: 8px;
    }
  `],
})
export class ForensicToolbarComponent {
  @Input() hasMask = true;
  @Output() brightnessChange = new EventEmitter<number>();
  @Output() contrastChange = new EventEmitter<number>();
  @Output() maskOpacityChange = new EventEmitter<number>();
  @Output() reset = new EventEmitter<void>();

  brightness = signal(100);
  contrast = signal(100);
  maskOpacityPercent = signal(60);

  onBrightnessChange(value: number): void {
    this.brightness.set(value);
    this.brightnessChange.emit(value);
  }

  onContrastChange(value: number): void {
    this.contrast.set(value);
    this.contrastChange.emit(value);
  }

  onMaskOpacityChange(value: number): void {
    this.maskOpacityPercent.set(value);
    this.maskOpacityChange.emit(value / 100);
  }

  resetAll(): void {
    this.onBrightnessChange(100);
    this.onContrastChange(100);
    this.onMaskOpacityChange(60);
    this.reset.emit();
  }
}
