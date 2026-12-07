/** biome-ignore-all lint/a11y/useButtonType: <explanation> */
"use client";

import { useRef, useState, useEffect, useMemo, useCallback } from "react";
import {
  TerminalComponent,
  type TerminalHandle,
  type TerminalOutput,
} from "@/components/TerminalComponent";
import { ConflictEditor } from "@/components/ConflictEditor";
import { ConfirmButton } from "@/components/confirm-button";
import { SavedSessions } from "@/components/saved-sessions";
import { GoalBar } from "@/components/GoalBar";
import { GitGraphComponent } from "@/components/GitGraphComponent";
import { type GitState, createEmptyGitState } from "@/lib/gitState";
import { writeFile } from "@/lib/gitConflicts";
import { LESSONS, startLesson } from "@/lib/lessons";
import { runCommand } from "@/lib/runCommand";
import { DEMOS, type DemoType } from "@/lib/demoCommands";
import { gitConfig } from "@/lib/gitGraphConfig";
import { cn } from "@/lib/utils";
import { type GraphSettings, SETTINGS_PRESETS } from "./presetSettings";
import {
  GroupedSelect,
  type GroupedSelectOption,
} from "@/components/ui/grouped-select";
import {
  QUESTS,
  type Quest,
  getCompletedQuestIds,
  saveCompletedQuestId,
} from "@/lib/questSystem";
import {
  playPop,
  playCommit,
  playBranch,
  playMerge,
  playBoing,
  playSuccess,
} from "@/lib/audioFx";
import { VisualizerHeader } from "@/components/visualizer-header";
import { ConceptIntuitionFab } from "@/components/concept-drawer";
import { Backdrop } from "@/components/backdrop";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Segmented } from "@/components/ui/segmented";
import { deepCloneGitState } from "@/lib/gitExecutor/deepCloneGitState";
import {
  deserializeGitState,
  serializeGitState,
} from "@/lib/gitStateSerialize";
import { useAppUser } from "@/hooks/useAppUser";
import type { GitContext } from "@/lib/validators/chat";
import { RotateCcw, Sliders, Save, FolderOpen } from "lucide-react";
import confetti from "canvas-confetti";

const SETTINGS_STORAGE_KEY = "git-graph-settings";

export default function GitVisualizerPage() {
  const [gitState, setGitState] = useState<GitState>(createEmptyGitState());
  const terminalRef = useRef<TerminalHandle>(null);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoIndex, setDemoIndex] = useState(0);
  const [isStacked, setIsStacked] = useState(false);
  const [selectedDemo, setSelectedDemo] = useState<string>("merge");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [graphLayout, setGraphLayout] = useState<"presentation" | "compact">(
    "presentation",
  );
  const [completedQuestIds, setCompletedQuestIds] = useState<string[]>([]);
  const [newlyUnlockedQuest, setNewlyUnlockedQuest] = useState<Quest | null>(
    null,
  );
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [lastCommand, setLastCommand] = useState("");
  const [lastOutput, setLastOutput] = useState("");
  const [sessionStatus, setSessionStatus] = useState<string | null>(null);
  const [lessonStart, setLessonStart] = useState<GitState | null>(null);
  const [lessonRun, setLessonRun] = useState(0);
  const [isSessionsOpen, setIsSessionsOpen] = useState(false);
  // True once the visitor has changed the sandbox themselves (not a demo)
  const [hasOwnWork, setHasOwnWork] = useState(false);
  // A menu choice waiting for "yes, clear my work"
  const [pendingChoice, setPendingChoice] = useState<string | null>(null);

  const { user, isSignedIn, refresh } = useAppUser();
  const sessionTrackedRef = useRef(false);

  const demoTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const typingRef = useRef<NodeJS.Timeout | null>(null);
  const openedFromLinkRef = useRef(false);
  // Goes up on every stop, so a stopped run can tell it must not carry on
  const demoRunRef = useRef(0);
  const demoModeRef = useRef(demoMode);
  const spaceResolveRef = useRef<null | (() => void)>(null);
  const exportStatusTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const presentationPresetSettings =
    SETTINGS_PRESETS.find((preset) => preset.key === "presentation")
      ?.settings ?? {};

  const defaultSettings: GraphSettings = {
    COMMIT_RADIUS: gitConfig.COMMIT_RADIUS,
    NODE_SPACING_X: gitConfig.NODE_SPACING_X,
    NODE_SPACING_Y: gitConfig.NODE_SPACING_Y,
    OFFSET_LEFT: gitConfig.OFFSET_LEFT,
    OFFSET_TOP: gitConfig.OFFSET_TOP,
    ARC_CURVATURE: gitConfig.ARC_CURVATURE,
    LONG_DISTANCE_THRESHOLD: gitConfig.LONG_DISTANCE_THRESHOLD,
    CUBIC_CURVE_CONTROL_POINT: gitConfig.CUBIC_CURVE_CONTROL_POINT,
    INVERT_CUBIC_CURVES: gitConfig.INVERT_CUBIC_CURVES,
    MESSAGE_OFFSET: gitConfig.MESSAGE_OFFSET,
    MESSAGE_WRAP_LENGTH: gitConfig.MESSAGE_WRAP_LENGTH,
    SHOW_TEXT_LABELS: gitConfig.SHOW_TEXT_LABELS,
    COMMIT_HASH_FONT_SIZE: gitConfig.COMMIT_HASH_FONT_SIZE,
    COMMIT_MESSAGE_FONT_SIZE: gitConfig.COMMIT_MESSAGE_FONT_SIZE,
    BRANCH_LABEL_FONT_SIZE: gitConfig.BRANCH_LABEL_FONT_SIZE,
    TAG_LABEL_FONT_SIZE: gitConfig.TAG_LABEL_FONT_SIZE,
    EDGE_WIDTH: gitConfig.EDGE_WIDTH,
    SHOW_MERGE_TYPE_LABELS: gitConfig.SHOW_MERGE_TYPE_LABELS,
    INITIAL_DEMO_DELAY: 0,
    DEMO_STEP_ON_SPACE: false,
    TERMINAL_FONT_SIZE: 14,
    TYPING_DELAY: gitConfig.TYPING_DELAY,
    COMMAND_DELAY: gitConfig.COMMAND_DELAY,
    ACTION_ANIMATION_DELAY: gitConfig.ACTION_ANIMATION_DELAY,
    GRAPH_ANIMATION_DURATION: gitConfig.GRAPH_ANIMATION_DURATION,
    ALLOW_FAST_FORWARD_MERGES: false,
    FOCUS_NODE_TOP_OFFSET: 40,
    FOCUS_NODE_BOTTOM_OFFSET: 40,
    GRAPH_ROTATION: 0,
    ...presentationPresetSettings,
  };

  const [settings, setSettings] = useState<GraphSettings>(defaultSettings);
  const graphConfig = useMemo(
    () => ({ ...gitConfig, ...settings }),
    [settings],
  );

  const currentDemoCommands = useMemo(
    () => DEMOS[selectedDemo as DemoType] || [],
    [selectedDemo],
  );

  const demoProgress = useMemo(() => {
    if (!demoMode || currentDemoCommands.length === 0) return undefined;
    return Math.min(1, demoIndex / Math.max(1, currentDemoCommands.length));
  }, [demoMode, demoIndex, currentDemoCommands.length]);

  const lesson = LESSONS.find((l) => selectedDemo === `lesson:${l.id}`);
  const lessonDone = Boolean(
    lesson && lessonStart && lesson.isComplete(gitState, lessonStart),
  );
  const nextQuest = QUESTS.find((q) => !completedQuestIds.includes(q.id));

  useEffect(() => {
    setCompletedQuestIds(getCompletedQuestIds());
  }, []);

  useEffect(() => {
    if (!isSignedIn || sessionTrackedRef.current) {
      return;
    }
    sessionTrackedRef.current = true;
    void fetch("/api/user/stats/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "session" }),
    });
  }, [isSignedIn]);

  const gitContext: GitContext = useMemo(
    () => ({
      currentBranch: gitState.currentBranch,
      commitCount: gitState.commits.size,
      lastCommand: lastCommand || undefined,
      lastOutput: lastOutput || undefined,
      branches: Array.from(gitState.branches.keys()),
    }),
    [gitState, lastCommand, lastOutput],
  );

  const saveSession = async () => {
    if (!user?.isPro) {
      setSessionStatus("Pro required to save sessions");
      return;
    }

    const name = window.prompt("Name this session");
    if (!name?.trim()) {
      return;
    }

    const response = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        gitState: serializeGitState(deepCloneGitState(gitState)),
      }),
    });

    if (response.ok) {
      setSessionStatus("Session saved");
    } else {
      setSessionStatus("Could not save session");
    }
  };

  const loadSession = async (id: string) => {
    setIsSessionsOpen(false);

    const response = await fetch(`/api/sessions/${id}`).catch(() => null);
    const data = response?.ok
      ? ((await response.json()) as {
          session?: { gitState: unknown; name: string };
        })
      : null;

    if (!data?.session) {
      setSessionStatus("Could not load session");
      return;
    }

    demoRunRef.current += 1;
    stopTyping();
    setDemoMode(false);
    if (lesson) setSelectedDemo("merge");
    setSelectedCommitId(null);
    setPendingChoice(null);
    setHasOwnWork(false);
    setGitState(deserializeGitState(data.session.gitState));
    setSessionStatus(`Loaded "${data.session.name}"`);
    terminalRef.current?.clearHistory?.();
  };

  // "Open" on the profile page links here with ?session=<id>
  useEffect(() => {
    if (!user?.isPro || openedFromLinkRef.current) return;
    openedFromLinkRef.current = true;
    const id = new URLSearchParams(window.location.search).get("session");
    if (!id) return;
    window.history.replaceState(null, "", "/git-visualizer");
    void loadSession(id);
  }, [user?.isPro]);

  const checkQuests = useCallback(
    (newState: GitState, previousState: GitState) => {
      const currentDone = getCompletedQuestIds();
      for (const quest of QUESTS) {
        if (!currentDone.includes(quest.id)) {
          if (quest.checkCompleted(newState, previousState)) {
            const updated = saveCompletedQuestId(quest.id);
            setCompletedQuestIds(updated);
            setNewlyUnlockedQuest(quest);
            playSuccess();
            confetti({
              disableForReducedMotion: true,
              particleCount: 65,
              spread: 70,
              origin: { y: 0.4 },
            });
            setTimeout(() => {
              setNewlyUnlockedQuest(null);
            }, 4500);
            break;
          }
        }
      }
    },
    [],
  );

  // A lesson has its own goal; elsewhere, check the quests
  const checkGoals = (newState: GitState, previousState: GitState) => {
    if (!lesson || !lessonStart) {
      checkQuests(newState, previousState);
    } else if (
      !lesson.isComplete(previousState, lessonStart) &&
      lesson.isComplete(newState, lessonStart)
    ) {
      playSuccess();
      confetti({
        disableForReducedMotion: true,
        particleCount: 65,
        spread: 70,
        origin: { y: 0.4 },
      });
    }
  };

  const runFromEditor = (command: string) => {
    const result = runCommand(command, gitState);
    const timestamp = Date.now();
    terminalRef.current?.addOutput({
      type: "command",
      text: `$ ${command}`,
      timestamp,
    });
    terminalRef.current?.addOutput({
      type: result.success ? "success" : "error",
      text: result.message,
      timestamp,
    });
    setLastCommand(command);
    setLastOutput(result.message);
    if (result.newState) {
      setHasOwnWork(true);
      setGitState(result.newState);
      checkGoals(result.newState, gitState);
    }
  };

  const sliderSettings = [
    {
      key: "INITIAL_DEMO_DELAY",
      label: "Initial demo delay",
      min: 0,
      max: 5000,
      step: 100,
    },
    {
      key: "TYPING_DELAY",
      label: "Typing delay",
      min: 0,
      max: 200,
      step: 5,
    },
    {
      key: "COMMAND_DELAY",
      label: "Command delay",
      min: 0,
      max: 2000,
      step: 50,
    },
    {
      key: "ACTION_ANIMATION_DELAY",
      label: "Action delay",
      min: 0,
      max: 3000,
      step: 50,
    },
    {
      key: "GRAPH_ANIMATION_DURATION",
      label: "Graph anim duration",
      min: 0,
      max: 2000,
      step: 50,
    },
    {
      key: "TERMINAL_FONT_SIZE",
      label: "Terminal font size",
      min: 10,
      max: 24,
      step: 1,
    },
    {
      key: "COMMIT_RADIUS",
      label: "Commit radius",
      min: 8,
      max: 28,
      step: 1,
    },
    {
      key: "NODE_SPACING_X",
      label: "Node spacing X",
      min: 30,
      max: 120,
      step: 2,
    },
    {
      key: "NODE_SPACING_Y",
      label: "Node spacing Y",
      min: 30,
      max: 120,
      step: 2,
    },
    {
      key: "EDGE_WIDTH",
      label: "Edge width",
      min: 1,
      max: 8,
      step: 0.5,
    },
  ] as const;

  const toggleSettings = () => {
    playPop();
    setIsSettingsOpen((prev) => !prev);
  };

  const updateSetting = <K extends keyof GraphSettings>(
    key: K,
    value: GraphSettings[K],
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const exportSettings = async () => {
    playPop();
    const settingsText = JSON.stringify(settings, null, 4);
    try {
      await navigator.clipboard.writeText(settingsText);
      setExportStatus("Copied to clipboard!");
    } catch {
      window.prompt("Copy settings preset:", settingsText);
      setExportStatus("Prompted");
    }

    if (exportStatusTimeoutRef.current) {
      clearTimeout(exportStatusTimeoutRef.current);
    }
    exportStatusTimeoutRef.current = setTimeout(() => {
      setExportStatus(null);
    }, 2000);
  };

  const applyPreset = (presetKey: string) => {
    playPop();
    const preset = SETTINGS_PRESETS.find((item) => item.key === presetKey);
    if (!preset) return;
    setSettings((prev) => ({ ...prev, ...preset.settings }));
  };

  const DEMO_OPTIONS: GroupedSelectOption[] = [
    { key: "lessons-title", label: "Rescue lessons", isGroupTitle: true },
    ...LESSONS.map((l) => ({ key: `lesson:${l.id}`, label: l.title })),
    { key: "sep-0", label: "", isSeparator: true },
    { key: "merges-title", label: "Basic merges", isGroupTitle: true },
    { key: "merge", label: "Simple merge" },
    { key: "fast_forward_merge", label: "Fast-forward merge" },
    { key: "regular_merge", label: "Regular merge commit" },
    { key: "squash_merge", label: "Squash merge (--squash)" },
    { key: "sep-1", label: "", isSeparator: true },
    {
      key: "complex-merges-title",
      label: "Complex merges",
      isGroupTitle: true,
    },
    { key: "merge_2", label: "Multiple merges" },
    { key: "merge_flow", label: "Merge flow" },
    { key: "merge_flow_6", label: "Merge flow (6 branches)" },
    { key: "merge_flow_7", label: "Merge flow (varied)" },
    { key: "merge_conflict", label: "Merge conflict" },
    { key: "sep-2", label: "", isSeparator: true },
    { key: "other-title", label: "Other operations", isGroupTitle: true },
    { key: "branching_2", label: "Simple branching" },
    { key: "rebasing", label: "Rebase" },
    { key: "tagging", label: "Tagging" },
    { key: "resetting", label: "Reset" },
  ];

  const handleCommand = async (command: string): Promise<TerminalOutput> => {
    const trimmed = command.trim();
    setLastCommand(trimmed);

    const isDemoPlayback = demoModeRef.current;

    const result = runCommand(trimmed, gitState);

    if (!result.success) {
      playBoing();
      setLastOutput(result.message);
      return {
        type: "error",
        text: result.message,
        timestamp: Date.now(),
      };
    }

    // Sound feedback based on command intent
    if (trimmed.startsWith("git commit")) {
      playCommit();
    } else if (
      trimmed.startsWith("git branch") ||
      trimmed.includes("checkout -b")
    ) {
      playBranch();
    } else if (trimmed.startsWith("git merge")) {
      playMerge();
    } else if (trimmed.startsWith("git reset")) {
      playBoing();
    } else {
      playPop();
    }

    setLastOutput(result.message);

    // Update git state if command succeeded
    if (result.newState) {
      if (!isDemoPlayback) setHasOwnWork(true);
      setGitState(result.newState);
      checkGoals(result.newState, gitState);
    }

    // Not awaited: the terminal must not wait for the network
    if (isSignedIn && !isDemoPlayback) {
      void fetch("/api/user/stats/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "command" }),
      }).catch(() => {});
    }

    return {
      type: "success",
      text: result.message,
      timestamp: Date.now(),
    };
  };

  useEffect(() => {
    demoModeRef.current = demoMode;
  }, [demoMode]);

  const waitForSpace = (): Promise<void> => {
    return new Promise((resolve) => {
      spaceResolveRef.current = resolve;
    });
  };

  useEffect(() => {
    if (!demoMode || !settings.DEMO_STEP_ON_SPACE) {
      spaceResolveRef.current = null;
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        const resolver = spaceResolveRef.current;
        if (resolver) {
          spaceResolveRef.current = null;
          resolver();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [demoMode, settings.DEMO_STEP_ON_SPACE]);

  const typeCommand = async (command: string): Promise<void> => {
    return new Promise((resolve) => {
      let index = 0;
      // Stopping the demo clears this, and the promise is then left unsettled
      const typeInterval = setInterval(() => {
        if (index <= command.length) {
          terminalRef.current?.setInput?.(command.substring(0, index));
          index++;
        } else {
          clearInterval(typeInterval);
          typingRef.current = null;
          resolve();
        }
      }, graphConfig.TYPING_DELAY);
      typingRef.current = typeInterval;
    });
  };

  const runDemoCommand = async (
    commandIndex: number,
    demoCommands: string[],
  ) => {
    if (!demoCommands || commandIndex >= demoCommands.length) {
      setDemoMode(false);
      return;
    }

    const run = demoRunRef.current;
    const stopped = () => demoRunRef.current !== run;

    if (commandIndex === 0 && settings.INITIAL_DEMO_DELAY > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, settings.INITIAL_DEMO_DELAY),
      );
      if (stopped()) return;
    }

    const command = demoCommands[commandIndex];

    if (settings.DEMO_STEP_ON_SPACE) {
      await waitForSpace();
      if (stopped()) return;
    }

    await typeCommand(command);

    if (settings.DEMO_STEP_ON_SPACE) {
      await waitForSpace();
      if (stopped()) return;
    } else {
      await new Promise((resolve) =>
        setTimeout(resolve, graphConfig.COMMAND_DELAY),
      );
      if (stopped()) return;
    }

    terminalRef.current?.executeCurrentInput?.();

    demoTimeoutRef.current = setTimeout(() => {
      setDemoIndex(commandIndex + 1);
    }, graphConfig.ACTION_ANIMATION_DELAY);
  };

  useEffect(() => {
    if (demoMode && currentDemoCommands.length > 0) {
      runDemoCommand(demoIndex, currentDemoCommands);
    }

    return () => {
      if (demoTimeoutRef.current) {
        clearTimeout(demoTimeoutRef.current);
      }
    };
  }, [demoMode, demoIndex, selectedDemo]);

  useEffect(() => {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!stored) return;

    try {
      const parsed = JSON.parse(stored) as Partial<GraphSettings>;
      setSettings((prev) => ({
        ...prev,
        ...parsed,
        ALLOW_FAST_FORWARD_MERGES: false,
      }));
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const startDemo = () => {
    playPop();
    const cmds = DEMOS[selectedDemo as DemoType] || [];
    if (!cmds || cmds.length === 0) return;

    if (isSignedIn) {
      // Non-blocking stats update
      void fetch("/api/user/stats/event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "demo" }),
      }).catch(() => {});
    }

    setSessionStatus(null);
    setDemoIndex(0);
    setDemoMode(true);
  };

  /** Drop a half-typed demo command. */
  const stopTyping = () => {
    if (!typingRef.current) return;
    clearInterval(typingRef.current);
    typingRef.current = null;
    terminalRef.current?.setInput?.("");
  };

  const stopDemo = () => {
    playPop();
    demoRunRef.current += 1;
    stopTyping();
    setDemoMode(false);
    if (demoTimeoutRef.current) {
      clearTimeout(demoTimeoutRef.current);
    }
  };

  /** Empty the sandbox, or build the starting repo if a lesson is chosen. */
  const resetGit = (choice = selectedDemo) => {
    playBoing();
    stopDemo();
    const chosen = LESSONS.find((l) => choice === `lesson:${l.id}`);
    const start = chosen ? startLesson(chosen) : null;
    setLessonStart(start);
    setLessonRun((run) => run + 1);
    setNewlyUnlockedQuest(null);
    setPendingChoice(null);
    setHasOwnWork(false);
    setGitState(start ?? createEmptyGitState());
    setDemoIndex(0);
    setSelectedCommitId(null);
    terminalRef.current?.clearHistory?.();
  };

  const chooseFromMenu = (value: string) => {
    setSelectedDemo(value);
    resetGit(value);
  };

  // Whether there is anything on screen that would be lost
  const hasWork =
    gitState.commits.size > 0 || Object.keys(gitState.workdir ?? {}).length > 0;

  const applyGraphLayout = (layout: "presentation" | "compact") => {
    playPop();
    setGraphLayout(layout);
    applyPreset(layout === "presentation" ? "presentation" : "speedy");
  };

  return (
    <div className="flex h-dvh flex-col overflow-clip">
      <Backdrop />
      <VisualizerHeader
        isPro={user?.isPro ?? false}
        isSignedIn={Boolean(isSignedIn)}
        branchName={gitState.currentBranch}
        statusMessage={sessionStatus}
      >
        <div className="w-36 max-w-full sm:w-48">
          <GroupedSelect
            label="Demo or lesson"
            value={selectedDemo}
            onChange={(value) => {
              if (hasOwnWork) setPendingChoice(value);
              else chooseFromMenu(value);
            }}
            options={DEMO_OPTIONS}
          />
        </div>
        {(DEMOS[selectedDemo as DemoType]?.length ?? 0) > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={demoMode ? stopDemo : startDemo}
          >
            {demoMode ? "Stop demo" : "Play demo"}
          </Button>
        ) : null}
        <ConfirmButton
          variant="ghost"
          size="sm"
          needsConfirm={hasWork}
          confirmLabel="Clear everything?"
          onConfirm={() => resetGit()}
        >
          <RotateCcw aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Reset</span>
        </ConfirmButton>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={toggleSettings}
        >
          <Sliders aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Settings</span>
        </Button>
        {user?.isPro ? (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void saveSession()}
            >
              <Save aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Save</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsSessionsOpen(true)}
            >
              <FolderOpen aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Load</span>
            </Button>
          </>
        ) : null}
      </VisualizerHeader>

      <main className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 md:p-3">
        <h1 className="sr-only">Git visualizer</h1>
        {newlyUnlockedQuest && (
          <output className="card-chai flex shrink-0 items-center justify-between gap-3 px-3 py-2">
            <div>
              <p className="text-sm font-semibold text-green-700 dark:text-green-400">
                Goal complete: {newlyUnlockedQuest.title}
              </p>
              <p className="text-xs text-muted-foreground">
                +{newlyUnlockedQuest.xp} XP · {newlyUnlockedQuest.subtitle}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setNewlyUnlockedQuest(null)}
            >
              Close
            </Button>
          </output>
        )}

        {pendingChoice ? (
          <div
            role="alert"
            className="card-chai flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2"
          >
            <p className="text-sm">
              Open "
              {DEMO_OPTIONS.find((option) => option.key === pendingChoice)
                ?.label ?? pendingChoice}
              "? This clears your current work.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => chooseFromMenu(pendingChoice)}
              >
                Clear and open
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPendingChoice(null)}
              >
                Keep my work
              </Button>
            </div>
          </div>
        ) : null}

        {lesson ? (
          <GoalBar
            key={`${lesson.id}-${lessonRun}`}
            label="Lesson"
            title={lesson.title}
            goal={lesson.goal}
            hints={lesson.hints}
            done={lessonDone}
            onRestart={() => resetGit()}
            onExit={() => {
              setSelectedDemo("merge");
              resetGit("merge");
            }}
          />
        ) : nextQuest && !demoMode ? (
          <GoalBar
            key={nextQuest.id}
            label="Next goal"
            title={nextQuest.title}
            goal={nextQuest.description}
            hints={[nextQuest.hintCommand]}
          />
        ) : null}

        <div
          className={cn(
            "grid min-h-0 flex-1 grid-rows-2 gap-2 pb-14",
            isStacked
              ? "grid-cols-1"
              : "grid-cols-1 lg:grid-cols-2 lg:grid-rows-1",
          )}
        >
          <div className={cn("min-h-0", isStacked ? "h-1/2" : "h-full")}>
            <TerminalComponent
              ref={terminalRef}
              onCommand={handleCommand}
              placeholder="git status"
              helpText='Type git commands and watch the graph. To make changes: echo "hi" > notes.txt, touch, rm, ls, cat. To practice pull: teammate "message".'
              fontSize={settings.TERMINAL_FONT_SIZE}
              refocusOnEnter={!settings.DEMO_STEP_ON_SPACE}
            />
          </div>

          <div
            className={cn(
              "card-chai flex min-h-0 flex-col overflow-hidden",
              isStacked ? "h-1/2" : "h-full",
            )}
          >
            <div className="flex items-center justify-between gap-3 border-b border-card-edge px-3 py-2">
              <h2 className="text-sm font-medium">
                {gitState.merge ? "Conflict to resolve" : "Commit graph"}
              </h2>
              <Segmented
                label="Graph layout"
                value={graphLayout}
                onChange={applyGraphLayout}
                options={[
                  { value: "presentation", label: "Presentation" },
                  { value: "compact", label: "Compact" },
                ]}
              />
            </div>
            {gitState.merge ? (
              <div className="min-h-0 flex-1">
                <ConflictEditor
                  state={gitState}
                  isPro={user?.isPro ?? false}
                  onEdit={(path, content) =>
                    setGitState(writeFile(gitState, path, content))
                  }
                  key={lessonRun}
                  onRun={runFromEditor}
                />
              </div>
            ) : (
              <div className="min-h-0 flex-1">
                <GitGraphComponent
                  gitState={gitState}
                  onCommitClick={setSelectedCommitId}
                  config={graphConfig}
                  demoProgress={demoProgress}
                  reserveRightColumn={true}
                  followMainHead={true}
                />
              </div>
            )}
          </div>
        </div>
      </main>

      <ConceptIntuitionFab
        gitContext={gitContext}
        isSignedIn={Boolean(isSignedIn)}
        chatLimit={user?.limits.chatDailyLimit}
        chatUsed={user?.limits.chatMessagesToday}
        onChatSent={() => void refresh()}
      />

      <Drawer open={isSessionsOpen} onOpenChange={setIsSessionsOpen}>
        <DrawerContent title="Saved sessions">
          <SavedSessions
            confirmOpen={hasWork}
            onOpen={(id) => void loadSession(id)}
          />
        </DrawerContent>
      </Drawer>

      <Drawer open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DrawerContent title="Graph settings">
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Presets</legend>
            <div className="grid grid-cols-2 gap-2">
              {SETTINGS_PRESETS.map((preset) => (
                <Button
                  key={preset.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applyPreset(preset.key)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-2 text-sm font-medium">
              Dimensions and speeds
            </legend>
            {sliderSettings.map((item) => {
              const value =
                (settings[item.key as keyof GraphSettings] as number) ??
                (defaultSettings[item.key as keyof GraphSettings] as number);
              return (
                <label key={item.key} className="block space-y-1">
                  <span className="flex justify-between text-xs">
                    <span>{item.label}</span>
                    <span className="font-mono text-muted-foreground">
                      {value}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    step={item.step}
                    value={value}
                    onChange={(e) =>
                      updateSetting(
                        item.key as keyof GraphSettings,
                        Number(
                          e.target.value,
                        ) as GraphSettings[keyof GraphSettings],
                      )
                    }
                    className="w-full cursor-pointer accent-foreground"
                  />
                </label>
              );
            })}
          </fieldset>

          <Button type="button" onClick={exportSettings}>
            {exportStatus || "Copy settings JSON"}
          </Button>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
