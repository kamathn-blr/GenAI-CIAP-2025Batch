'use client';

import * as React from 'react';
import { FileText, UploadCloud, AlertCircle, X } from 'lucide-react';
import { extractText } from '@/lib/extractor';
import { MAX_FILE_SIZE } from '@/lib/validation';

interface FileUploadDropzoneProps {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  disabled?: boolean;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];

export function FileUploadDropzone({ file, onFileSelect, disabled = false }: FileUploadDropzoneProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const validateAndSet = async (selected: File) => {
    setError(null);
    const ext = '.' + selected.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(`Unsupported file type (${ext}). Please upload PDF, DOCX, or TXT.`);
      return;
    }
    try {
      // Verify we can extract text; result not needed here
      await extractText(selected);
      onFileSelect(selected);
    } catch (e: any) {
      setError(`Failed to extract text: ${e.message}`);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await validateAndSet(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await validateAndSet(e.target.files[0]);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (file) {
    return (
      <div className="rounded-2xl border border-purple-500/30 bg-purple-500/5 p-4 flex items-center justify-between transition-all">
        <div className="flex items-center space-x-3 min-w-0 pr-3">
          <div className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 shrink-0">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">{file.name}</p>
            <p className="text-[11px] text-muted-foreground">{formatFileSize(file.size)}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onFileSelect(null);
            if (inputRef.current) inputRef.current.value = '';
          }}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          title="Remove file"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-purple-600 bg-purple-500/10 scale-[0.99]'
            : 'border-border/80 bg-muted/20 hover:border-purple-400 dark:hover:border-purple-600 hover:bg-muted/40'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTENSIONS.join(',')}
          onChange={handleInputChange}
          disabled={disabled}
          className="hidden"
        />
        <div className="flex flex-col items-center justify-center space-y-2">
          <div className="h-11 w-11 rounded-2xl bg-purple-100 dark:bg-purple-950/60 flex items-center justify-center text-purple-600 dark:text-purple-400 shadow-xs">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-foreground">
              <span className="text-purple-600 dark:text-purple-400 underline font-bold">Click to browse</span> or drag &amp; drop document
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">Supports text-based PDF, DOCX, or TXT (max 50 MB)</p>
          </div>
        </div>
      </div>
      {error && (
        <div className="flex items-center space-x-1.5 text-xs text-red-600 dark:text-red-400 px-1">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
