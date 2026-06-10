'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';
import { StudioLayout } from '@/components/studio/studio-layout';
import { TimelineView } from '@/components/timeline/timeline-view';
import { PreviewPlayer } from '@/components/preview/preview-player';
import { InspectorPanel } from '@/components/studio/inspector-panel';
import { WorkflowPanel } from '@/components/studio/workflow-panel';
import { AssetPanel } from '@/components/studio/asset-panel';
import { StoryboardView } from '@/components/storyboard/storyboard-view';
import { ScriptPanel } from '@/components/script/script-panel';
import { VideoCreationPanel } from '@/components/video/video-creation-panel';
import { DashboardPanel } from '@/components/dashboard/dashboard-panel';
import { ViralLibraryPanel } from '@/components/viral/viral-library-panel';
import { ColdStartPanel } from '@/components/cold-start/cold-start-panel';
import { CompliancePanel } from '@/components/compliance/compliance-panel';
import { TtsPanel } from '@/components/tts/tts-panel';
import { BgmPanel } from '@/components/bgm/bgm-panel';
import { ClipAssemblyPanel } from '@/components/clip/clip-assembly-panel';
import { TasksPanel } from '@/components/tasks/tasks-panel';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { renderApi } from '@/lib/api';
import { useStudioStore } from '@/stores/studio-store';
import { TimelineEngine } from 'editor-core';
import { createNodeId, type SceneComposition } from 'shared';

export default function StudioPage() {
  const { engine, initEngine, addToast, renderJobStatus, renderJobId } = useStudioStore();
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const router = useRouter();

  // Redirect to onboarding if authenticated but not completed
  React.useEffect(() => {
    if (!isLoading && isAuthenticated && user && !user.onboardingCompleted) {
      router.replace('/onboarding');
    }
    // In production (auth required), redirect unauthenticated users to login
    const authRequired = process.env.NEXT_PUBLIC_AUTH_REQUIRED === 'true';
    if (!isLoading && !isAuthenticated && authRequired) {
      router.replace('/login');
    }
  }, [isLoading, isAuthenticated, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-gray-400 animate-pulse">Loading...</div>
      </div>
    );
  }

  // Auto-resume: persist renderJobId and recover on reload
  React.useEffect(() => {
    if (renderJobId && renderJobStatus !== 'idle') {
      if (typeof window !== 'undefined') {
        localStorage.setItem('lastRenderJobId', renderJobId);
      }
    }
  }, [renderJobId, renderJobStatus]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedJobId = localStorage.getItem('lastRenderJobId');
    if (!savedJobId) return;
    // Check if this job is still in progress on server
    renderApi.getJob(savedJobId).then((job) => {
      if (job.status === 'running' || job.status === 'queued') {
        addToast(`Resuming render job ${savedJobId.slice(0, 6)}…`, 'info');
        // Subscribe to SSE stream to pick up progress
        const es = renderApi.streamProgress(savedJobId);
        es.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data as string) as { status?: string; progress?: number; publicUrl?: string };
            if (data.status === 'completed') {
              useStudioStore.setState({ renderJobStatus: 'completed', renderOutputUrl: data.publicUrl ?? null, renderJobProgress: 1 });
              addToast('Resumed render complete! Ready to download.', 'success');
              localStorage.removeItem('lastRenderJobId');
              es.close();
            } else if (data.status === 'failed') {
              useStudioStore.setState({ renderJobStatus: 'failed' });
              addToast('Resumed render failed.', 'error');
              localStorage.removeItem('lastRenderJobId');
              es.close();
            } else if (data.progress != null) {
              useStudioStore.setState({ renderJobProgress: data.progress / 100 });
            }
          } catch { /* skip */ }
        };
        es.onerror = () => es.close();
      } else if (job.status === 'completed' && job.publicUrl) {
        addToast('Previous render finished — download available!', 'info');
        useStudioStore.setState({ renderJobStatus: 'completed', renderOutputUrl: job.publicUrl });
      }
    }).catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize engine with empty composition on first render
  React.useEffect(() => {
    if (!engine) {
      const compId = createNodeId();
      const rootId = createNodeId();

      const emptyComposition: SceneComposition = {
        id: compId,
        rootNodeId: rootId,
        nodes: {
          [rootId]: {
            type: 'group',
            id: rootId,
            parentId: null,
            childrenIds: [],
            transform: {
              position: { x: 0, y: 0 },
              scale: { x: 1, y: 1 },
              rotation: 0,
              opacity: 1,
              anchorPoint: { x: 0.5, y: 0.5 },
              skew: { x: 0, y: 0 },
              crop: null,
            },
            animations: [],
            visibility: 'visible',
            lockState: 'editable',
            zIndex: 0,
            renderLayer: 'content' as const,
            blendMode: 'normal' as const,
            label: 'Root',
            flatten: false,
          },
        },
        bounds: { width: 1920, height: 1080, aspectRatio: 16 / 9 },
        durationInFrames: 270,
        fingerprint: {
          nodeHash: 'init',
          graphHash: 'init',
          frameRange: { start: 0 as never, end: 270 as never },
        },
        updatedAt: Date.now(),
      } as unknown as SceneComposition;

      const newEngine = new TimelineEngine(emptyComposition);
      initEngine(newEngine);
    }
  }, [engine, initEngine]);

  const composition = engine?.composition ?? null;

  return (
    <ErrorBoundary>
      <StudioLayout
        preview={<PreviewPlayer composition={composition} />}
        timeline={<TimelineView />}
        inspector={<InspectorPanel />}
        workflow={<WorkflowPanel />}
        assets={<AssetPanel />}
        storyboard={<StoryboardView />}
        script={<ScriptPanel />}
        creation={<VideoCreationPanel />}
        dashboard={<DashboardPanel />}
        viral={<ViralLibraryPanel />}
        coldstart={<ColdStartPanel />}
        compliance={<CompliancePanel />}
        tts={<TtsPanel />}
        bgm={<BgmPanel />}
        clip={<ClipAssemblyPanel />}
        tasks={<TasksPanel />}
      />
    </ErrorBoundary>
  );
}
