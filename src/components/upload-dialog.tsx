'use client';

import { useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import {
  MAX_CAPTION_LENGTH,
  MAX_UPLOAD_BYTES,
  MAX_USER_NAME_LENGTH,
} from '@/lib/upload-validation';
import type { BunnyImage } from '@/types/bunny';

type UploadDialogProps = {
  onUploaded: (item: BunnyImage) => void;
};

type UploadError = {
  error?: string;
};

export function UploadDialog({ onUploaded }: UploadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [userName, setUserName] = useState('');
  const [caption, setCaption] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    formRef.current?.reset();
    setFile(null);
    setUserName('');
    setCaption('');
    setError(null);
    setIsDragging(false);
  }

  function openDialog() {
    resetForm();
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (!isSubmitting) {
      dialogRef.current?.close();
    }
  }

  function selectFile(selected: File | undefined) {
    if (!selected) {
      return;
    }
    if (!selected.type.startsWith('image/')) {
      setFile(null);
      setError('Please choose an image file.');
      return;
    }
    if (selected.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setError('Please choose an image smaller than 10 MB.');
      return;
    }
    setFile(selected);
    setError(null);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files[0]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError('Please choose a bunny photo before sharing.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    const body = new FormData();
    body.append('file', file);
    body.append('userName', userName);
    body.append('caption', caption);
    body.append('website', String(new FormData(event.currentTarget).get('website') ?? ''));

    try {
      const response = await fetch('/api/bunnies', { method: 'POST', body });
      const payload = await response.json() as UploadError & { item?: BunnyImage };
      if (!response.ok || !payload.item) {
        throw new Error(payload.error || 'The bunny could not be shared. Please try again.');
      }
      onUploaded(payload.item);
      dialogRef.current?.close();
      resetForm();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Upload failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <button className="button button-primary upload-trigger" type="button" onClick={openDialog}>
        <span aria-hidden="true">＋</span>
        I saw a bunny!
      </button>
      <dialog
        ref={dialogRef}
        className="upload-dialog"
        aria-labelledby="upload-title"
        onCancel={(event) => {
          if (isSubmitting) {
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeDialog();
          }
        }}
      >
        <div className="dialog-panel">
          <div className="dialog-heading">
            <div>
              <p className="eyebrow">Spread the joy</p>
              <h2 id="upload-title">Share your bunny</h2>
            </div>
            <button
              className="icon-button"
              type="button"
              aria-label="Close upload form"
              onClick={closeDialog}
              disabled={isSubmitting}
            >
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <form ref={formRef} onSubmit={handleSubmit}>
            <div
              className={`dropzone${isDragging ? ' is-dragging' : ''}${file ? ' has-file' : ''}`}
              onDragEnter={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setIsDragging(false);
                }
              }}
              onDrop={handleDrop}
            >
              <input
                className="file-input"
                id="bunny-file"
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif"
                aria-required="true"
                aria-describedby="file-help"
                disabled={isSubmitting}
                onChange={(event) => selectFile(event.target.files?.[0])}
              />
              <label className="dropzone-content" htmlFor="bunny-file">
                <span className="dropzone-icon" aria-hidden="true">↥</span>
                <strong>{file ? file.name : 'Drop your bunny photo here'}</strong>
                <span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB · Choose a different photo` : 'or click to choose a file'}</span>
                <small id="file-help">JPG, PNG, WebP, AVIF, GIF or HEIC · up to 10 MB · required</small>
              </label>
            </div>
            <div className="field">
              <label htmlFor="user-name">User name <span>Optional</span></label>
              <input
                id="user-name"
                name="userName"
                type="text"
                value={userName}
                maxLength={MAX_USER_NAME_LENGTH}
                autoComplete="name"
                placeholder="How should we credit you?"
                disabled={isSubmitting}
                onChange={(event) => setUserName(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="caption">Caption <span>Optional</span></label>
              <textarea
                id="caption"
                name="caption"
                value={caption}
                maxLength={MAX_CAPTION_LENGTH}
                rows={3}
                placeholder="Where did you spot this cutie?"
                disabled={isSubmitting}
                onChange={(event) => setCaption(event.target.value)}
              />
            </div>
            <div className="honeypot" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <p className="upload-note">Photos are resized, converted to JPG, and stripped of metadata before upload.</p>
            <button className="button button-primary submit-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Sharing your bunny…' : 'Share the bunny'}
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
