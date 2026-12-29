'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadDialog } from '@/components/upload-dialog';
import { imageTimestamp } from '@/lib/image-file';
import type { BunnyImage, GalleryPage } from '@/types/bunny';

type ErrorResponse = {
  error?: string;
};

export function BunnyGallery() {
  const [items, setItems] = useState<BunnyImage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<string | null>(null);
  const hasMoreRef = useRef(true);
  const loadingRef = useRef(false);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMoreRef.current) {
      return;
    }

    loadingRef.current = true;
    setIsLoading(true);
    setError(null);
    const query = cursorRef.current
      ? `?cursor=${encodeURIComponent(cursorRef.current)}&limit=12`
      : '?limit=12';

    try {
      const response = await fetch(`/api/bunnies${query}`);
      const payload = await response.json() as GalleryPage & ErrorResponse;
      if (!response.ok) {
        throw new Error(payload.error || 'Bunnies could not be loaded.');
      }
      setItems((current) => {
        const existing = new Set(current.map((item) => item.file));
        return [...current, ...payload.items.filter((item) => !existing.has(item.file))];
      });
      cursorRef.current = payload.nextCursor;
      hasMoreRef.current = payload.nextCursor !== null;
      setHasMore(payload.nextCursor !== null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Bunnies could not be loaded.');
    } finally {
      loadingRef.current = false;
      setIsLoading(false);
      setIsInitialized(true);
    }
  }, []);

  useEffect(() => {
    void loadMore();
  }, [loadMore]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || error) {
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) {
        void loadMore();
      }
    }, { rootMargin: '800px 0px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [error, hasMore, isLoading, loadMore]);

  function handleUploaded(item: BunnyImage) {
    setItems((current) => [
      item,
      ...current.filter((existing) => existing.file !== item.file),
    ].sort((left, right) => imageTimestamp(right.file)! - imageTimestamp(left.file)!));
    setNotice('Thank you! Your bunny is now at the top of the gallery.');
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <Link className="brand" href="/" aria-label="4bun home">
          <Image src="/favicon.svg" alt="" width="40" height="40" />
          <span>4bun</span>
        </Link>
        <UploadDialog onUploaded={handleUploaded} />
      </header>
      <main>
        <section className="hero" aria-labelledby="page-title">
          <p className="eyebrow">A little corner of the internet</p>
          <h1 id="page-title">A fresh supply<br />of bunnies.</h1>
          <p className="hero-copy">Shared by people who looked up and saw something wonderful.</p>
        </section>
        {notice && (
          <div className="notice" role="status">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}>×</button>
          </div>
        )}
        <section className="gallery-section" aria-label="Bunny photo gallery" aria-busy={isLoading}>
          {items.length > 0 && (
            <div className="gallery-grid">
              {items.map((item) => (
                <article className="bunny-card" key={item.file}>
                  <div className="image-frame">
                    <Image
                      src={item.url}
                      alt={item.caption || `Bunny shared by ${item.userName}`}
                      fill
                      sizes="(max-width: 370px) 100vw, (max-width: 599px) 50vw, (max-width: 899px) 33vw, (max-width: 1199px) 25vw, (max-width: 1499px) 20vw, 16vw"
                      unoptimized
                    />
                  </div>
                  <div className="bunny-details">
                    <div className="attribution">
                      <span className="avatar" aria-hidden="true">{item.userName.charAt(0).toUpperCase()}</span>
                      <strong>{item.userName}</strong>
                      {item.source && (
                        <a href={item.source.url} target="_blank" rel="noreferrer" aria-label={`View original post by ${item.userName} on Bluesky`}>
                          Bluesky ↗
                        </a>
                      )}
                    </div>
                    {item.caption && <p>{item.caption}</p>}
                  </div>
                </article>
              ))}
            </div>
          )}
          {!isInitialized && (
            <div className="gallery-grid skeleton-grid" aria-label="Loading bunnies">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="skeleton-card" key={index}><div /><span /><span /></div>
              ))}
            </div>
          )}
          {isInitialized && items.length === 0 && !isLoading && !error && (
            <div className="empty-state">
              <Image src="/favicon.svg" alt="" width="64" height="64" />
              <h2>No bunnies here yet</h2>
              <p>Be the first to share a little hopping joy.</p>
            </div>
          )}
          <div ref={sentinelRef} className="gallery-sentinel" aria-live="polite">
            {isLoading && isInitialized && <span className="loading-label">Finding more bunnies…</span>}
            {error && (
              <div className="load-error" role="alert">
                <p>{error}</p>
                <button className="button button-secondary" type="button" onClick={() => void loadMore()}>Try again</button>
              </div>
            )}
            {!isLoading && !error && hasMore && isInitialized && items.length > 0 && (
              <button className="button button-secondary load-more" type="button" onClick={() => void loadMore()}>
                Load more bunnies
              </button>
            )}
            {!hasMore && items.length > 0 && <p className="end-message">You’ve reached the end of the burrow. 🐰</p>}
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <span>Made for bunny spotters everywhere.</span>
        <a href="https://bsky.app/search?q=%23bunnyalert" target="_blank" rel="noreferrer">#bunnyalert on Bluesky ↗</a>
      </footer>
    </div>
  );
}
