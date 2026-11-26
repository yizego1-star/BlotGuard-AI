import { Component, OnInit, OnDestroy, ViewChild, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Subject, takeUntil } from 'rxjs';
import { CanvasViewerComponent } from './canvas-viewer/canvas-viewer.component';
import { SuspectListComponent } from './suspect-list/suspect-list.component';
import { ProbabilityChartComponent } from './probability-chart/probability-chart.component';
import { ForensicToolbarComponent } from './forensic-toolbar/forensic-toolbar.component';
import {
  MockDataService,
  DetectionResult,
  SuspectRegion,
} from '../../core/services/mock-data.service';
import { ReportService } from '../../core/services/report.service';
import { RiskLevel, TaskService, TaskResult, TaskStatus } from '../../core/services/task.service';
import { predictionLabel, riskBackground, riskLabel } from '../../core/risk-level';

/** 多图任务中每张图片的展示数据 */
interface ImageItem {
  status: 'pending' | 'succeeded' | 'failed';
  errorMessage: string | null;
  id: string;
  index: number;
  label: string;
  sourceName: string;
  pageNumber: number | null;
  originalImageUrl: string;
  maskAvailable: boolean;
  maskImageUrl: string | null;
  localizationMessage: string;
  score: number | null;
  prediction: TaskResult['prediction'];
  riskLevel: RiskLevel | null;
  applicable: boolean;
  domainMessage: string;
}

@Component({
  selector: 'app-detection-detail',
  standalone: true,
  imports: [
    CommonModule,
    MatProgressSpinnerModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    MatTooltipModule,
    CanvasViewerComponent,
    SuspectListComponent,
    ProbabilityChartComponent,
    ForensicToolbarComponent,
  ],
  templateUrl: './detection-detail.component.html',
  styleUrl: './detection-detail.component.scss',
})
export class DetectionDetailComponent implements OnInit, OnDestroy {
  @ViewChild('canvasViewer') canvasViewer?: CanvasViewerComponent;

  result = signal<DetectionResult | null>(null);
  loading = signal(true);
  errorMessage = signal('');
  isSample = signal(false);
  brightness = signal(100);
  contrast = signal(100);
  selectedRegionId = signal<number | null>(null);
  selectedImageIndex = signal(0);

  downloading = signal(false);
  readonly predictionLabel = predictionLabel;
  private destroy$ = new Subject<void>();

  readonly previewUrl = signal('');
  readonly taskFileName = signal('');
  private readonly taskStatus = signal<TaskStatus['status'] | null>(null);

  readonly taskPhase = computed(() => {
    if (this.taskStatus() === 'pending') return '等待检测';
    if (this.taskStatus() === 'processing') return '正在检测';
    return '正在读取检测结果';
  });

  /** 从 result 构建多图列表 */
  imageItems = computed<ImageItem[]>(() => {
    const r = this.result();
    if (!r) return [];
    return r.images.map((image, index) => ({
      id: image.id,
      status: image.status,
      errorMessage: image.errorMessage,
      index,
      label: image.pageNumber == null ? `第 ${index + 1} 张` : `第 ${image.pageNumber} 页`,
      sourceName: image.sourceName,
      pageNumber: image.pageNumber,
      originalImageUrl: image.originalImageUrl,
      maskAvailable: image.maskAvailable,
      maskImageUrl: image.maskImageUrl,
      localizationMessage: image.localizationMessage,
      score: image.scoreGenerated,
      prediction: image.prediction,
      riskLevel: image.riskLevel,
      applicable: image.applicable,
      domainMessage: image.domainMessage,
    }));
  });

  /** 当前选中图片 */
  currentImage = computed<ImageItem>(() => {
    const items = this.imageItems();
    const idx = this.selectedImageIndex();
    return items[idx] || items[0];
  });

  /** 文件类型（从文件名推断） */
  fileType = computed<'image' | 'pdf' | 'docx'>(() => {
    const name = this.result()?.fileName?.toLowerCase() || '';
    if (name.endsWith('.pdf')) return 'pdf';
    if (name.endsWith('.docx')) return 'docx';
    return 'image';
  });

  fileTypeLabel = computed(() => {
    switch (this.fileType()) {
      case 'pdf': return 'PDF 文档';
      case 'docx': return 'Word 文档';
      default: return '图片文件';
    }
  });

  constructor(
    private route: ActivatedRoute,
    private mockDataService: MockDataService,
    private taskService: TaskService,
    private reportService: ReportService,
    private snackBar: MatSnackBar,
    private router: Router,
  ) {
    const info = this.router.currentNavigation()?.extras.info as { previewFile?: File } | undefined;
    if (info?.previewFile) {
      this.taskFileName.set(info.previewFile.name);
      this.previewUrl.set(URL.createObjectURL(info.previewFile));
    }
  }

  ngOnInit(): void {
    const taskId = this.route.snapshot.paramMap.get('taskId') || '';

    const isMockSample = this.mockDataService.getSampleEntries?.()?.some((s: { id: string }) => s.id === taskId);
    if (isMockSample || !taskId) {
      this.isSample.set(true);
      setTimeout(() => {
        this.result.set(this.mockDataService.getDetectionResult(taskId));
        this.loading.set(false);
      }, 400);
      return;
    }

    this.taskService.pollTaskStatus(taskId, this.destroy$).subscribe({
      next: (status) => {
        this.taskStatus.set(status.status);
        this.taskFileName.set(status.file_name);
        if (status.status === 'completed') {
          this.taskService.getTaskResult(taskId).pipe(takeUntil(this.destroy$)).subscribe({
            next: (r) => {
              this.result.set(this.mapTaskResult(taskId, r));
              this.loading.set(false);
            },
            error: (err) => {
              this.loading.set(false);
              const message = err?.error?.message || err?.message || '获取检测结果失败';
              this.errorMessage.set(message);
            },
          });
        } else if (status.status === 'failed') {
          this.loading.set(false);
          this.errorMessage.set(status.error_message || '检测任务失败');
        }
      },
      error: (err) => {
        this.loading.set(false);
        const message = err?.error?.message || err?.message || '轮询任务状态失败，请检查网络连接';
        this.errorMessage.set(message);
      },
    });
  }

  clearPreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set('');
  }

  ngOnDestroy(): void {
    this.clearPreview();
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** 切换图片 */
  selectImage(index: number): void {
    this.selectedImageIndex.set(index);
    this.resetCanvasView();
  }

  resetCanvasView(): void {
    this.canvasViewer?.resetView();
  }

  private mapTaskResult(taskId: string, r: TaskResult): DetectionResult {
    const images = (r.items || []).map((item, index) => ({
      id: item.item_id || `${taskId}-${index}`,
      status: item.status,
      errorMessage: item.error?.message ?? null,
      sourceName: item.source_name,
      pageNumber: item.page_number,
      originalImageUrl: item.original_image_url,
      maskAvailable: item.mask_available,
      maskImageUrl: item.mask_image_url,
      localizationMessage: item.localization_message ?? '当前版本仅提供整图风险判断',
      scoreGenerated: item.score_generated,
      prediction: item.prediction,
      riskLevel: item.risk_level,
      applicable: item.applicable,
      domainMessage: item.domain_message ?? '该图片未通过 Western Blot 图像域预检',
    }));
    return {
      id: taskId,
      fileName: r.filename,
      uploadTime: '',
      status: 'completed',
      originalImageUrl: r.original_image_url,
      maskAvailable: r.mask_available,
      maskImageUrl: r.mask_image_url,
      localizationMessage: r.localization_message ?? '当前版本不提供区域定位',
      scoreGenerated: r.score_generated,
      riskLevel: r.risk_level,
      applicable: r.applicable,
      domainMessage: r.domain_message ?? '',
      riskLevelIsExperimental: r.risk_level_is_experimental,
      modelVersion: r.model_version ?? '',
      threshold: r.threshold,
      reportAvailable: r.report_available,
      processingTime: r.processing_time ?? 0,
      suspectRegions: r.suspect_regions,
      modelProbabilities: r.model_probabilities,
      images: images.length ? images : [{
        status: 'succeeded',
        errorMessage: null,
        id: taskId,
        sourceName: r.filename,
        pageNumber: null,
        originalImageUrl: r.original_image_url,
        maskAvailable: r.mask_available,
        maskImageUrl: r.mask_image_url,
        localizationMessage: r.localization_message ?? '当前版本仅提供整图风险判断',
        scoreGenerated: r.score_generated,
        prediction: r.prediction,
        riskLevel: r.risk_level,
        applicable: r.applicable,
        domainMessage: r.domain_message ?? '该图片未通过 Western Blot 图像域预检',
      }],
    };
  }

  goToWorkspace(): void {
    this.router.navigate(['/workspace']);
  }

  onRegionSelected(region: SuspectRegion): void {
    this.selectedRegionId.set(region.id);
  }

  onMaskOpacityChange(opacity: number): void {
    this.canvasViewer?.setMaskOpacity(opacity);
  }

  downloadReport(): void {
    const r = this.result();
    if (!r) return;

    this.downloading.set(true);
    this.reportService.downloadReport(r.id).subscribe({
      next: (blob) => {
        this.reportService.triggerDownload(blob, `检测报告_${r.fileName}.pdf`);
        this.downloading.set(false);
        this.snackBar.open('报告下载成功', '关闭', { duration: 3000 });
      },
      error: () => {
        this.downloading.set(false);
        this.snackBar.open('报告下载失败，请稍后重试', '关闭', { duration: 4000 });
      },
    });
  }

  getRiskColor(level?: RiskLevel | null): string {
    return riskBackground(level ?? undefined);
  }

  getRiskLabel(level?: RiskLevel | null): string {
    return riskLabel(level ?? undefined);
  }
}
