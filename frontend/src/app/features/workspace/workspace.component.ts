import { Component, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpEventType } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { UploadService } from '../../core/services/upload.service';
import { UploadSuccessDialogComponent } from '../../upload-success-dialog/upload-success-dialog.component';

export interface UploadRecord {
  taskId: string;
  fileName: string;
  fileSize: number;
  uploadTime: string;
}

const HISTORY_KEY = 'blotguard_upload_history';

function loadHistory(): UploadRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(records: UploadRecord[]): void {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(records));
}

/**
 * WorkspaceComponent — 工作台
 *
 * 功能：拖拽/点击上传文件，实时进度条
 */
@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatDialogModule,
  ],
  templateUrl: './workspace.component.html',
  styleUrl: './workspace.component.scss',
})
export class WorkspaceComponent implements OnDestroy {
  readonly uploadProgress = signal<number | null>(null);
  readonly uploadStatus = signal<'idle' | 'uploading' | 'success' | 'error'>('idle');
  readonly uploadError = signal('');
  readonly selectedFile = signal<File | null>(null);
  readonly previewUrl = signal('');
  isDragOver = signal(false);

  private readonly ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.tiff', '.tif'];
  readonly acceptedFileTypes = this.ALLOWED_EXTENSIONS.join(',');
  readonly maxFileSizeMB = 30;
  private readonly MAX_FILE_SIZE = this.maxFileSizeMB * 1024 * 1024;

  constructor(
    private uploadService: UploadService,
    private dialog: MatDialog,
  ) {}

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    if (this.uploadStatus() === 'uploading') return;

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (this.uploadStatus() !== 'idle') this.resetUpload();
      if (this.validateFile(file)) {
        this.startUpload(file);
      }
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      if (this.validateFile(file)) {
        this.startUpload(file);
      }
      input.value = '';
    }
  }

  private validateFile(file: File): boolean {
    const fileName = file.name.toLowerCase();
    const hasValidExt = this.ALLOWED_EXTENSIONS.some(ext => fileName.endsWith(ext));
    if (!hasValidExt) {
      this.uploadError.set(`不支持的文件格式，请上传：${this.ALLOWED_EXTENSIONS.join('、')}`);
      return false;
    }

    if (file.size > this.MAX_FILE_SIZE) {
      this.uploadError.set(`文件过大（${this.formatFileSize(file.size)}），最大允许 ${this.maxFileSizeMB}MB`);
      return false;
    }

    return true;
  }

  private startUpload(file: File): void {
    this.clearPreview();
    this.selectedFile.set(file);
    if (/\.(jpe?g|png|tiff?)$/i.test(file.name)) {
      this.previewUrl.set(URL.createObjectURL(file));
    }
    this.uploadError.set('');
    this.uploadProgress.set(null);
    this.uploadStatus.set('uploading');

    this.uploadService.uploadFile(file).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) {
          if (event.total) this.uploadProgress.set(Math.floor((100 * event.loaded) / event.total));
        } else if (event.type === HttpEventType.Response && event.body) {
          this.handleUploadSuccess(file, event.body.task_id);
        }
      },
      error: (err) => {
        this.uploadStatus.set('error');
        const message = err?.error?.message || err?.message || '上传失败，请检查网络连接';
        this.uploadError.set(message);
      },
    });
  }

  private handleUploadSuccess(file: File, taskId: string): void {
    this.uploadStatus.set('success');

    // 记录到上传历史
    const history = loadHistory();
    history.unshift({
      taskId,
      fileName: file.name,
      fileSize: file.size,
      uploadTime: new Date().toLocaleString('zh-CN'),
    });
    saveHistory(history);

    this.dialog.open(UploadSuccessDialogComponent, {
      data: { fileName: file.name, taskId, previewFile: this.previewUrl() ? file : undefined },
      disableClose: true,
    }).afterClosed().subscribe((action) => {
      if (action === 'continue') this.resetUpload();
    });
  }

  clearPreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set('');
  }

  resetUpload(): void {
    this.clearPreview();
    this.selectedFile.set(null);
    this.uploadError.set('');
    this.uploadStatus.set('idle');
  }

  ngOnDestroy(): void {
    this.clearPreview();
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }
}
