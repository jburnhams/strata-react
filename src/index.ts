/**
 * strata-react: an opinionated React + Tailwind v4 framework for building product frontends.
 * Components ship structure, behaviour, states and accessibility; the look comes from the
 * product's own theme. Every component has a Storybook story for each of its states.
 *
 * @module strata-react
 */

export { cn, typeSteps } from "./lib/utils";
export {
  createFormat,
  format,
  NBSP,
  MISSING,
  toDate,
  type BinaryByteUnit,
  type ByteUnit,
  type BytesOptions,
  type CountOptions,
  type CurrencyOptions,
  type DateFormatter,
  type DateInput,
  type Format,
  type FormatOptions,
  type NumberFormatter,
} from "./lib/format";
export { useInView, type InViewOptions } from "./lib/in-view";
export { useCountdown, type CountdownOptions } from "./lib/countdown";
export { BalancedRow } from "./components/balanced-row";
export { TypingPad, largestNumber, type TypingPadProps } from "./components/typing-pad";
export { beginShowing, isShowing, useShowing } from "./lib/showing";
export { followAim } from "./lib/follow";
export { useSettledStatus, useViewPointers, useWheelZoom, type ViewPointerOptions } from "./lib/viewer-input";
export type { IconComponent } from "./lib/icon";

export {
  Button,
  IconButton,
  RowAction,
  buttonVariants,
  type ButtonProps,
  type IconButtonProps,
  type RowActionProps,
} from "./components/button";
export {
  Menu,
  ContextMenu,
  CommandMenu,
  CommandLegend,
  useCommands,
  commandShortcut,
  labelOf,
  type Command,
  type MenuEntry,
  type MenuProps,
  type ContextMenuProps,
  type CommandMenuProps,
  type CommandsOptions,
} from "./components/commands";
export { geo, type LatLng } from "./lib/geo";
export { formatChord, matchesChord, parseChord, isReservedChord, detectPlatform, type Platform } from "./lib/chords";
export { Toolbar, ToolbarSeparator, type ToolbarProps } from "./components/toolbar";
export {
  FilterBar,
  chosenFilters,
  type FilterBarProps,
  type FilterSearch,
  type FilterSelect,
  type FilterSwitch,
} from "./components/filter-bar";
export { PauseButton } from "./components/pause-button";
export { Toggle, ToggleGroup, type ToggleProps, type ToggleGroupProps, type ToggleOption } from "./components/toggle";
export { Switch, type SwitchProps } from "./components/switch";
export { Dialog, AlertDialog, type DialogProps, type AlertDialogProps } from "./components/dialog";
export { Popover, type PopoverProps } from "./components/popover";
export { Tooltip, type TooltipProps } from "./components/tooltip";
export { Checkbox, type CheckboxProps, type CheckboxGesture } from "./components/checkbox";
export {
  AsyncButton,
  useAsyncAction,
  type Phase,
  type AsyncLabels,
  type AsyncAction,
  type AsyncActionOptions,
  type FieldErrors,
} from "./components/async-button";
export {
  Field,
  Input,
  Textarea,
  NativeSelect,
  ChoiceGroup,
  type FieldProps,
  type Choice,
  type NativeSelectProps,
  type ChoiceGroupProps,
} from "./components/field";
export { Status, type Tone } from "./components/status";
export { TAG_SLOTS, TagLozenge, tagColour } from "./components/tag-lozenge";
export { Metric, MetricStrip, type MetricProps } from "./components/metric";
export { Meter, crossedThreshold, type MeterProps, type MeterThreshold } from "./components/meter";
export {
  SystemPanel,
  useSystemInfo,
  diskThresholds,
  type SystemPanelProps,
  type SystemInfoLike,
  type SystemFolder,
  type SystemService,
  type SystemFact,
} from "./components/system-panel";
export { CompositionBar, type CompositionBarProps, type CompositionPart } from "./components/composition";
export { LinkCard, LinkCardList, type LinkCardProps } from "./components/link-card";
export {
  DataView,
  EmptyState,
  LoadError,
  Skeleton,
  StaleNotice,
  type Load,
  type LoadFailure,
  type Stale,
} from "./components/data-view";
export {
  NumberField,
  Slider,
  RangeSlider,
  ColorField,
  type NumberFieldProps,
  type SliderProps,
  type RangeSliderProps,
  type ColorFieldProps,
  type RangeProps,
} from "./components/value-controls";
export { SecretField, type SecretFieldProps, type SecretTestResult } from "./components/secret-field";
export { Alert, type AlertProps } from "./components/alert";
/** What became of a tool call that asked a person for input: waiting, answered, or cancelled with what to check. */
export {
  InputRequestNotice,
  type InputRequestNoticeProps,
  type InputRequestOutcome,
} from "./components/input-request-notice";
export { usePlayerWarnings, type PlayerWarning, type PlayerWarningEvent } from "./components/player-warning";
export {
  toast,
  toastTimeout,
  StrataToastRegion,
  type ToastContentProps,
  type StrataToastRegionProps,
} from "./components/toast";
export { useClientWork, type ClientWork, type WorkContext, type WorkPhase } from "./lib/client-work";
export {
  JobStatus,
  jobProgressText,
  type JobStatusProps,
  type JobFailure,
  type JobProgress,
  type JobWords,
} from "./components/job-status";
export { useJobAction, type JobAction, type JobActionOptions } from "./components/job-action";
export {
  WorkflowSummary,
  summariseWorkflow,
  describeWorkflowSummary,
  type WorkflowSummaryProps,
  type WorkflowSummaryData,
  type WorkflowSummaryState,
  type WorkflowSummaryWords,
} from "./components/workflow-steps";
export {
  WorkflowSteps,
  type WorkflowStepsProps,
  type WorkflowStage,
  type StageState,
  type StageWords,
} from "./components/workflow-steps";
export { JobsTable, type JobsTableProps, type JobRow } from "./components/jobs-table";
export { ScheduleTable, type ScheduleTableProps, type ScheduleRow } from "./components/schedule-table";
export { Concealed, useRevealed, type ConcealedProps, type Revealed } from "./components/concealed";
export { Thumbnail, ThumbnailSkeleton, type ThumbnailProps, type AspectRatio } from "./components/thumbnail";
export { FilmStrip, pickEvenly, frameAt, type FilmStripProps, type FilmFrame } from "./components/film-strip";
export {
  MediaContents,
  currentItem,
  type MediaContentsProps,
  type MediaContentsItem,
} from "./components/media-contents";
export {
  skipAction,
  marksFor,
  type MediaMark,
  type SkipLevel,
  type SkipSteps,
  type SkipAction,
} from "./components/media-skip";
export {
  DataTable,
  TableSkeleton,
  parseSort,
  serialiseSort,
  type CellValue,
  type Column,
  type Sort,
  type DataTableProps,
  type RowSelection,
  type RowExpansion,
} from "./components/data-table";
export {
  type MediaFullscreen,
  MediaPlayer,
  useMediaElement,
  useAttachedSource,
  SPEECH_RATES,
  type MediaPlayerProps,
  type MediaTextTrack,
  type MediaElementState,
  type MediaElementOptions,
  type MediaWindow,
  type StreamContext,
  type StreamAttachment,
  type SourceAttacher,
  type StreamQualities,
  type MediaProblem,
  type MediaSource,
  type MediaSession,
  type MediaHeading,
  type MediaProgress,
  type ResumeWords,
} from "./components/media-player";
export {
  useMediaStats,
  mediaStatRows,
  type MediaStats,
  type MediaStat,
  type StreamStats,
} from "./components/media-stats";
export {
  useMediaSpans,
  SpanActions,
  PlayerNotice,
  type SpanActionsNotice,
  type MediaSpanData,
  type SpanKind,
  type SpanBehaviour,
  type SpanOutcome,
  type SpanWords,
  type MediaSpansState,
} from "./components/media-spans";
export { TranscriptView, type TranscriptViewProps, type TranscriptSeek } from "./components/transcript-view";
export {
  phraseAt,
  wordAt,
  wordId,
  phraseOfWordId,
  isDoubtful,
  phraseDoubtful,
  type TranscriptGroup,
  type TranscriptPhrase,
  type TranscriptPhraseState,
  type TranscriptWord,
} from "./lib/transcript";
export {
  Waveform,
  type WaveformProps,
  type WaveformMark,
  type WaveformMarkKind,
  type WaveformSpan,
  type WaveformTone,
} from "./components/waveform";
export {
  resamplePeaks,
  toPeakPair,
  peaksFromAudio,
  peakGain,
  spanForZoom,
  zoomForSpan,
  type WaveformPeaks,
  type PeakPair,
  type DecodedAudio,
} from "./lib/waveform";
export {
  MediaGroup,
  PlayWindowButton,
  joinMediaGroup,
  type GroupMember,
  type PlayWindowButtonProps,
} from "./components/media-group";
export { useTimeline, type TimelineClock, type TimelineClockOptions } from "./components/use-timeline";
export { TimelinePlayer, type TimelinePlayerProps } from "./components/timeline-player";
/** A moving drawing (an animated SVG) with a video's controls and the sound of its impacts. */
export { AnimationPlayer, type AnimationPlayerProps, type AnimationImpact } from "./components/animation-player";
/** The zoom buttons and sliders of a view over a long file (Waveform draws them; a timeline or an app can use them too). */
export { ZoomControls, type ZoomControlsProps } from "./components/zoom-controls";
/** Plays an edit list (stretches of files) as one timeline with no gap at the cuts; `useEditList` is its engine for a layout of the app's own. */
export {
  EditListPlayer,
  useEditList,
  type EditListPlayerProps,
  type EditListState,
  type EditListSlot,
  type EditListOptions,
} from "./components/edit-list-player";
/** Synchronized multi-camera video and N-track audio preview player with real-time dB gain and `clean`/`bleed` backing subtraction. */
export {
  MultiTrackPlayer,
  syncMediaElement,
  type MultiTrackAudioTrack,
  type MultiTrackPlayerProps,
  type MultiTrackVideoClip,
  type MultiTrackVideoLane,
} from "./components/multi-track-player";
/** The arithmetic of an edit list: where each clip starts, which clip plays at a time, and which clip needs a second element ready. */
export {
  editTimes,
  locateInEdit,
  editTimeOf,
  continues,
  nextBreak,
  type EditClip,
  type EditTimes,
} from "./lib/edit-list";
export {
  Transport,
  TimeReadout,
  SeekBar,
  SpanStrip,
  VolumeControl,
  RateChoice,
  MediaStage,
  StageGuides,
  transportShortcuts,
  type TransportProps,
  type SeekBarProps,
  type SeekBarSpan,
  type VolumeControlProps,
  type Precision,
} from "./components/media";
export {
  Timeline,
  TimelineZoomControls,
  useTimelineZoom,
  noOverlap,
  noGroupOverlap,
  type TimelineProps,
  type TimelineItem,
  type TimelineGroup,
  type TimelineLane,
  type TimelineMarker,
  type TimelineChange,
  type TimelineDrop,
} from "./components/timeline";
export { tickStep, ticksBetween, tickLabel } from "./lib/timeline";
/** Correct who spoke when: a lane per voice, other answers read-only beneath, keys to split, give, join, mark unclear and copy. */
export { SpeakerTimeline, type SpeakerTimelineProps, type SpeakerReference } from "./components/speaker-timeline";
/** Edits of speaker turns as pure functions, each returning the new turns and the step's name. */
export {
  UNCLEAR,
  assignTurns,
  copyTurns,
  freshId,
  mergeWithNext,
  newVoiceName,
  removeTurns,
  renameVoice,
  setEdge,
  splitTurn,
  turnsAt,
  voicesOf,
  type SpeakerTurn,
  type TurnEdit,
} from "./lib/speaker-turns";
export { SortableList, type SortableListProps, type DropTarget } from "./components/sortable-list";
export { DragSource, STRATA_DRAG_TYPE, type DragSourceProps, type DragData } from "./components/drag-source";
export { FileButton, FileDropZone, FileDropOverlay, FileOutcomes, MissingFile } from "./components/file-intake";
export { useObjectUrl } from "./lib/object-url";
export { PixelImage, pixelZoom, rgbaToBlob, type PixelImageProps } from "./components/pixel-image";
export { ByteView, type ByteViewProps, type ByteHighlight, type ByteRange } from "./components/byte-view";
export { Console, type ConsoleProps, type ConsoleLine, type ConsoleLevel } from "./components/console";
export {
  EventLog,
  type EventLogProps,
  type EventLogEntry,
  type EventLogImage,
  type EventLogAudio,
} from "./components/event-log";
export {
  ShortcutEditor,
  useRebindableShortcuts,
  checkKey,
  type Rebinding,
  type ShortcutOverrides,
  type KeyCheck,
} from "./components/shortcut-editor";
export {
  useFileIntake,
  matchesAccept,
  type FileIntake,
  type FileIntakeOptions,
  type FileOutcome,
} from "./lib/file-intake";
export {
  Inspector,
  InspectorSection,
  PropertyRow,
  PropertyList,
  type InspectorProps,
  type InspectorSectionProps,
  type PropertyRowProps,
  type Property,
  type PropertyListProps,
} from "./components/inspector";
export {
  Disclosure,
  useExpanded,
  type DisclosureProps,
  type DisclosureOpenProps,
  type Expanded,
  type ExpandedOptions,
} from "./components/disclosure";
export {
  BulkBar,
  useSelection,
  useChoices,
  type InitialSelection,
  type Choices,
  type ChoiceCounts,
} from "./components/selection";
export type { Implies } from "./lib/choice";
export { SelectableGrid, type SelectableGridProps, type TileAspect, type TileSize } from "./components/selectable-grid";
export {
  ViewOptions,
  useViewOptions,
  sortRows,
  type ViewOptionsProps,
  type ViewOptionsConfig,
  type ViewOptionsState,
  type ViewSort,
  type ViewGroup,
  type ViewGroupRows,
} from "./components/view-options";
/** A lamp by a board that waits for its question: red while a press does not count, green once it does, with its word; pulses when the shut board is pressed. */
export { ReadyLight, type ReadyLightProps } from "./components/ready-light";
/** One of a fixed set of twelve signs that show a round's aim without words (same, different, listen, most...), named by the app. */
export { CueSign, CUE_SIGNS, isCueSign, type CueSignName, type CueSignProps } from "./components/cue-sign";
export {
  ChoiceGrid,
  ChoiceGridSkeleton,
  type ChoiceGridProps,
  type ChoiceState,
  type ChoiceMarks,
  type ChoiceSize,
} from "./components/choice-grid";
export { PlaceBoard, type PlaceBoardProps, type PlaceState } from "./components/place-board";
export { Glimpse, type GlimpseProps, type GlimpseLook, type GlimpseWhy } from "./components/glimpse";
export { AssetLibrary, type AssetLibraryProps, type AssetTile, type AssetTileSize } from "./components/asset-library";
export {
  ReviewActions,
  reviewActions,
  type ReviewAction,
  type ReviewActionsProps,
  type ReviewStatus,
} from "./components/review-actions";
export { TileGrid, TileGridSkeleton, SelectableGridSkeleton, type TileGridProps } from "./components/tile-grid";
export { VirtualList } from "./components/virtual-list";
export { InfiniteList, LoadMore, type InfiniteListProps, type LoadMoreProps } from "./components/infinite-list";
export {
  LineChart,
  LineChartGroup,
  logScale,
  valueAt,
  type ChartMark,
  type ChartSpan,
  type GroupedChart,
  type LineChartGroupProps,
  type LineChartProps,
  type Point,
  type SpanTone,
  type YScale,
} from "./components/line-chart";
export {
  CursorScope,
  useSharedCursor,
  type CursorMapping,
  type CursorOwner,
  type CursorScopeProps,
  type SharedCursor,
} from "./components/cursor";
export { PageHeader } from "./components/page-header";
export {
  UndoBar,
  useUndoable,
  type PendingRemoval,
  type FailedRemoval,
  type Undoable,
  type UndoableOptions,
} from "./components/undo";
export { Done } from "./components/done";
export { AppShell, SideNav, Breadcrumb, type NavItem } from "./components/app-shell";
export { ErrorBoundary, ErrorNotice, RouteError, reportError, clearReportedError } from "./components/error-boundary";
export { Tabs, type TabItem } from "./components/tabs";
export { Density, type DensityName, type DensityProps } from "./components/density";
export type { ControlSize } from "./lib/control";
export {
  useHotkeys,
  KeysLegend,
  isTypingTarget,
  keyName,
  type Shortcut,
  type HotkeysOptions,
} from "./components/hotkeys";
export { useActiveItem, ActiveList, type ActiveItem } from "./components/active-list";
export {
  ThemeProvider,
  useColorScheme,
  useSystemColorScheme,
  ColorSchemeChoice,
  colorSchemeScript,
  COLOR_SCHEME_STORAGE_KEY,
  usePalette,
  PaletteChoice,
  paletteScript,
  palettes,
  DEFAULT_PALETTE,
  PALETTE_STORAGE_KEY,
  type PaletteOption,
  type PaletteState,
  type ColorScheme,
  type ColorSchemePreference,
  type ColorSchemeLabels,
  type ColorSchemeState,
} from "./components/theme";
export {
  StrataQueryProvider,
  createQueryClient,
  toLoad,
  staleOf,
  useLoad,
  usePoll,
  type Poll,
  useInfiniteLoad,
  useJob,
  isTaskRunning,
  useWorkflowRun,
  isWorkflowRunning,
  type WorkflowRunLike,
  type WorkflowRunOptions,
  apiPage,
  fetchJson,
  HttpError,
  describeHttpError,
  errorPayload,
  readErrorBody,
  type DescribeError,
  type ErrorBody,
  type FetchJsonOptions,
  type FetchJsonInit,
  createApi,
  createTypedApi,
  type TypedApi,
  type Api,
  type ApiOptions,
  type ApiPage,
  type InfiniteLoad,
  type InfiniteLoadOptions,
  type Job,
  type JobOptions,
  type More,
} from "./query";
export {
  createOutbox,
  useOutbox,
  useOutboxStarted,
  isRefusal,
  type Outbox,
  type OutboxOptions,
  type OutboxRequest,
  type OutboxItem,
  type OutboxRefusal,
  type OutboxSnapshot,
  type Delivery,
} from "./query/outbox";
export { OutboxStatus, type OutboxStatusProps } from "./components/outbox-status";
export { createReserve, useReserve, type Reserve, type ReserveOptions } from "./query/reserve";
export {
  ClipsProvider,
  useClips,
  useSayOnShow,
  clipsQueryKey,
  type Clips,
  type ClipsContext,
  type ClipsProviderProps,
  type SayOnShowOptions,
} from "./query/clips";
export { describeActionError, fieldErrorsOf } from "./lib/errors";
export { appBase, withBase } from "./lib/base";
export {
  startClientLog,
  logClientEvent,
  type ClientLogOptions,
  type ClientBatch,
  type ClientEventGroup,
  type ClientEventKind,
  type ClientTrail,
} from "./lib/client-log";
export { useSearchParam, type SearchParam, type SearchParamOptions } from "./lib/search-param";
export {
  speak,
  stopSpeaking,
  isSpeaking,
  useSpeaking,
  canSpeak,
  canPlayClips,
  canSay,
  textOf,
  pickVoice,
  useSpeech,
  type SpeakOptions,
  type Speech,
  type SpeechPart,
  type Saying,
  type UseSpeechOptions,
} from "./lib/speech";
/** Reads a grid's tiles aloud once, one at a time, saying which is being read so ChoiceGrid or PlaceBoard can light it (`reading`). */
export { useReadAloud, type ReadAloud, type ReadAloudOptions } from "./lib/read-aloud";
export { ReadAlong, type ReadAlongPart, type ReadAlongProps } from "./components/read-along";
/** A speech bubble over two to four characters, its tail on the speaker, the words shown or heard only; the characters answer "who said it". */
export { SpeakerBubble, type SpeakerBubbleProps } from "./components/speaker-bubble";
/** Word tiles to put in order in numbered slots, with a capital letter and a full stop as optional tiles; the order is the result. */
export {
  SentenceBuilder,
  orderOf,
  CAPITAL_KEY,
  STOP_KEY,
  type SentenceBuilderProps,
  type SentenceTile,
} from "./components/sentence-builder";
/** A plain face showing one of nine feelings, for "how did they feel?" rounds and ratings. */
export { FeelingFace, FEELINGS, FEELING_WORDS, type Feeling, type FeelingFaceProps } from "./components/feeling-face";
/** Three plain faces (happy, all right, sad) for a child to rate how something was; one tap picks, another face changes it, and it is never right or wrong. */
export { FaceScale, type FaceScaleProps, type FaceStep } from "./components/face-scale";
/** A story whose sentences are said from a recording, each word lit as spoken, with replay, one sentence alone and stop points. */
export {
  StoryReader,
  type StoryReaderHandle,
  type StoryReaderLabels,
  type StoryReaderProps,
  type StorySentence,
  type StoryWord,
} from "./components/story-reader";
/** A scene with pieces to move to named places by taps, keys or drag; every move is logged for the app to judge. */
export {
  SceneBoard,
  scenePlacement,
  sceneOrder,
  type SceneBoardProps,
  type SceneMove,
  type SceneName,
  type ScenePiece,
  type SceneTarget,
} from "./components/scene-board";
/** A named story picture: the picture or its name, a spoken name, a loading skeleton and shape marks for right and wrong. */
export { PictureCard, spokenName, type PictureCardProps } from "./components/picture-card";
/** Two sets of cards joined in pairs by taps, keys or drag; the app owns the pairs and the key. */
export {
  MatchPairs,
  matchResult,
  type MatchCard,
  type MatchPair,
  type MatchPairsProps,
  type MatchResult,
} from "./components/match-pairs";
/** Things sorted into two to four labelled bins, or shared out equally, by taps, keys or drag. */
export {
  SortBins,
  sortResult,
  type SortBin,
  type SortBinsProps,
  type SortItem,
  type SortResult,
} from "./components/sort-bins";
/** A token taken along a route between named places; the app owns the route and `routeResult` judges it. */
export {
  RouteBoard,
  directionWord,
  routeResult,
  type RouteBoardProps,
  type RoutePlace,
  type RouteResult,
} from "./components/route-board";
/** The tap-tap and drag gesture for moving one thing to a place, shared by the boards. */
export { usePickPlace, type PickPlace, type PickPlaceOptions } from "./components/use-pick-place";
/** Editable strip of tiles or blanks with click-to-highlight replace, press-again-to-clear/remove, and pointer drag. */
export {
  TileStrip,
  TileStripTrack,
  TileStripChoice,
  useTileStrip,
  moveTile,
  type TileTemplatePart,
  type TileStripCommonProps,
  type TileStripProps,
  type TileStripSequenceProps,
  type TileStripBlanksProps,
  type TileStripState,
  type TileStripTrackProps,
  type TileStripChoiceProps,
  type TileStripChoiceRenderProps,
} from "./components/tile-strip";
/** A picture that acts out a story's events as it is read (a hat jumps, a frog hops out), or shows its state after any sentence. */
export {
  SceneStage,
  stageStateAt,
  type SceneStageHandle,
  type SceneStageProps,
  type StageAction,
  type StageEntity,
  type StageEvent,
  type StageThing,
} from "./components/scene-stage";
/** A slider along a story's scenes that snaps to named stops: explore, flag the stop an event happened at, or pick one. */
export { SceneScrubber, type SceneScrubberProps, type ScrubberStop } from "./components/scene-scrubber";
/** A big tap button for a word heard in a sentence, judged by when the tap falls; step mode asks Yes or No word by word. */
export {
  ListenTap,
  judgeTap,
  summarise,
  TAP_AFTER,
  type ListenSummary,
  type ListenTapProps,
  type ListenWord,
  type TapJudgement,
} from "./components/listen-tap";
/** A set of pictures counted by tapping each one, then the total chosen; `CompareSets` draws groups at one scale to choose between. */
export {
  CompareSets,
  CountObjects,
  type CompareSet,
  type CompareSetsProps,
  type CountLayout,
  type CountObjectsProps,
} from "./components/count-objects";
/** A set that gains or loses things one at a time in front of the child (3 ducks, 2 more come), then the total chosen. */
export { ChangeSet, type ChangeSetProps } from "./components/change-set";
/** A speaking round: say a sentence or retell picture cards; the words heard are matched to the target leniently and a failed microphone never blocks. */
export {
  SayItBack,
  matchSpeech,
  type MatchPolicy,
  type Recognised,
  type RetellCard,
  type SayItBackProps,
  type SayResult,
  type SpeechMatch,
} from "./components/say-it-back";
/** A word shown as its sounds, each in a box: tap to hear a sound, slide to blend, or read it and choose the picture. */
export {
  WordBlend,
  type BlendChoice,
  type BlendMode,
  type BlendSegment,
  type WordBlendProps,
} from "./components/word-blend";
export { SayAgain, SayPicture, type SayAgainProps, type SayPictureProps } from "./components/say-again";
export {
  browserMicrophone,
  explainMicrophoneError,
  MicrophoneContext,
  MicrophoneError,
  useMicrophone,
  type Microphone,
  type MicrophoneStream,
} from "./lib/microphone";
export { LEVEL_FLOOR_DB, joinSamples, encodeWav, peakDb, speechLevel, type SpeechLevel } from "./lib/recording";
export {
  useRecorder,
  InputLevel,
  TakeLevel,
  inputLevelThresholds,
  type Recorder,
  type RecorderState,
  type Recording,
  type UseRecorderOptions,
  type InputLevelProps,
  type TakeLevelProps,
} from "./components/recorder";
export { createSegmenter, rmsDb, type Segment, type Segmenter, type SegmenterOptions } from "./lib/segmenter";
export {
  useAutoRecorder,
  ListeningLevel,
  type AutoRecorder,
  type AutoRecorderState,
  type AutoTake,
  type UseAutoRecorderOptions,
  type ListeningLevelProps,
} from "./components/auto-recorder";
export { ButtonLink, TextLink, type ButtonLinkProps, type TextLinkProps } from "./components/link";

export {
  Compare,
  type CompareProps,
  type CompareMode,
  type Candidate,
  type ImageMedia,
  type AudioMedia,
  type TextMedia,
  type VideoMedia,
} from "./components/compare";
export { ViewportFrame, useViewport, type ViewportFrameProps, type ViewportState } from "./components/viewport";
export { FullscreenFrame, canFullscreen, type FullscreenFrameProps } from "./components/fullscreen-frame";
export {
  FIT,
  MIN_SCALE,
  MAX_SCALE,
  clampViewport,
  zoomAt,
  actualPixelsScale,
  regionShares,
  boxViewport,
  type Viewport,
  type Region,
  type ShareBox,
} from "./lib/viewport";
export {
  PairVote,
  PairJudge,
  type PairVoteProps,
  type PairJudgeProps,
  type PairVoteSlot,
  type PairVoteWords,
  type PairAnswer,
  type Pair,
} from "./components/pair-vote";
export { CompareAudio, type CompareAudioProps } from "./components/compare-audio";
export { CompareVideoGrid, type CompareVideoGridProps } from "./components/compare-video-grid";
export { CompareVideo, type CompareVideoProps, type VideoMode, type VideoLoop } from "./components/compare-video";
export { CompareText, type CompareTextProps } from "./components/compare-text";
export { diffWords, type TextDifference, type TextSegment } from "./lib/text-diff";
export { loudnessOf, matchGains, gainToVolume, measureLoudness, type Loudness } from "./lib/loudness";
export { CompareGrid, type CompareGridProps } from "./components/compare-grid";
export {
  useDifference,
  useInkMatch,
  type DifferenceState,
  type InkMatchState,
  type ReadPixels,
} from "./components/difference";
export {
  differences,
  inkMatch,
  readPixels,
  resample,
  MAX_SIDE,
  DEFAULT_TOLERANCE,
  INK_COLOURS,
  type Difference,
  type InkColours,
  type InkMatch,
  type Pixels,
} from "./lib/image-diff";
export {
  Workspace,
  WorkspaceBar,
  Split,
  Pane,
  useWorkspaceState,
  type WorkspaceState,
  type PaneProps,
  type WorkspaceBarProps,
} from "./components/workspace";
export {
  useHistory,
  useHistoryState,
  type History,
  type HistoryOptions,
  type HistoryStep,
  type HistoryStateOptions,
  type SetOptions,
} from "./components/history";
/** Vector drawing on a picture: strokes as data, every change an operation, undo, and the full kit of tools. */
export {
  useDrawing,
  DrawingLayer,
  DrawingToolbar,
  type DrawTool,
  type DrawingOptions,
  type DrawingState,
  type DrawingLayerProps,
  type DrawingToolbarProps,
  type StrokeNoteWords,
  type ToolChoice,
  type BrushControl,
} from "./components/drawing";
export {
  BRUSHES,
  feedbackMarker,
  rainbowColour,
  widthAt,
  emptyDrawing,
  applyOp,
  invertOp,
  replay,
  rescaleDrawing,
  strokeBox,
  pointsBox,
  movePoints,
  fitPoints,
  hitsStroke,
  curvePoints,
  strokeAt,
  simplifyPoints,
  widthsOf,
  smoothPath,
  strokeShape,
  filterMarkup,
  drawingToSvg,
  newStrokeId,
  currentOf,
  type Brush,
  type BrushKind,
  type Nib,
  type Stroke,
  type StrokePoint,
  type StrokeChange,
  type StrokeShape,
  type Drawing,
  type DrawingOp,
  type Box as DrawingBox,
} from "./lib/drawing";
export {
  useAutoSave,
  useLeaveGuard,
  SaveStatus,
  type AutoSave,
  type AutoSaveOptions,
  type SaveState,
} from "./components/save";
export {
  RichText,
  Conversation,
  Composer,
  type RichTextProps,
  type ConversationProps,
  type ConversationTurn,
  type ConversationImage,
  type ComposerProps,
} from "./components/conversation";
export {
  parseRichText,
  parseInline,
  matchEntities,
  safeHref,
  plainText,
  type EntityMatch,
  type EntityMatcher,
  type Block as RichBlock,
  type Inline as RichInline,
} from "./lib/rich-text";
export {
  Lightbox,
  useLightboxUrl,
  type LightboxProps,
  type LightboxItem,
  type LightboxUrl,
} from "./components/lightbox";
export {
  RegionEditor,
  describeRegion,
  type RegionEditorProps,
  type EditableRegion,
  type RegionTone,
} from "./components/region-editor";
export { BookViewer, useBookUrl, type BookPage, type BookUrl, type BookViewerProps } from "./components/book-viewer";
export { findPage, pageName, sayPosition, viewOf, viewsOf, type PageNames } from "./lib/book";
export { BoxedPicture, type BoxedPictureProps } from "./components/boxed-picture";
export {
  BoxOverlay,
  BoxList,
  useBoxes,
  type BoxOverlayProps,
  type BoxListProps,
  type BoxesState,
  type BoxSource,
} from "./components/box-overlay";
export {
  readingOrder,
  zoomToBox,
  regionStyle,
  type BoxPoint,
  type PictureBox,
  type BoxTone,
  type PictureRegion,
} from "./lib/boxes";
export {
  moveRect,
  resizeRect,
  fitRect,
  drawRect,
  lerpRect,
  ease,
  turnedSize,
  turnRect,
  normaliseAngle,
  splitRect,
  joinRects,
  gutterOf,
  moveGutter,
  type Rect,
  type Handle,
  type RectLimits,
  type Easing,
} from "./lib/region";
export {
  SequenceTimeline,
  type SequenceTimelineProps,
  type SequenceItem,
  type CutRoom,
  type CutChange,
} from "./components/sequence-timeline";
export { snapToGrid, stepOnGrid, gridPoints, clampToRoom, settleCut, type Grid, type CutLimit } from "./lib/sequence";
export { Tree, type TreeProps, type TreeNodeState } from "./components/tree";
export {
  ValueView,
  keyLabel,
  mainText,
  DEFAULT_MAIN_KEYS,
  DEFAULT_MADE_KEYS,
  type ValueViewProps,
} from "./components/value-view";
export { CopyButton, describeCopyError, type CopyButtonProps } from "./components/copy-button";
export { BarList, type BarItem, type BarListProps } from "./components/bar-list";
export {
  GroupTable,
  type GroupTableProps,
  type GroupBy,
  type GroupDimension,
  type GroupMeasure,
  type GroupRow,
} from "./components/group-table";
export { HeatTable, type HeatTableProps } from "./components/heat-table";
export { YearCalendar, yearDays, type YearCalendarProps } from "./components/year-calendar";
/** A month of days with what is on each, drawn by how sure it is; choosing a day opens it. */
export { MonthCalendar, monthDays, type MonthCalendarItem, type MonthCalendarProps } from "./components/month-calendar";
export { Radar, RADAR_DASHES, type RadarProps, type RadarSeries } from "./components/radar";
export {
  SequenceDiagram,
  describeMessage,
  type SequenceDiagramProps,
  type SequenceLane,
  type SequenceMessage,
} from "./components/sequence-diagram";
export {
  FlowDiagram,
  layoutFlow,
  type FlowDiagramProps,
  type FlowEdge,
  type FlowNode,
} from "./components/flow-diagram";
export { routeEdge, placeLabel, exitPoint, type Box, type LabelBox, type Pt } from "./lib/flow-layout";
export {
  Landscape,
  parseCell,
  serialiseCell,
  type LandscapeCell,
  type LandscapeItem,
  type LandscapeLevel,
  type LandscapeProps,
} from "./components/landscape";
export { JsonView, jsonBranchPaths, type JsonViewProps } from "./components/json-view";
export {
  FolderPicker,
  parentOf,
  ancestorsOf,
  type FolderPickerProps,
  type Folder,
  type FolderListing,
} from "./components/folder-picker";
export {
  MarkableText,
  Mark,
  MarkSummary,
  type MarkableTextProps,
  type MarkKind,
  type MarkTone,
  type MarkPattern,
} from "./components/markable-text";
export { rangeBetween, countMarks, stepId } from "./lib/marks";
/** An analogue clock showing one time in a face people know; `clockWords` says a time as it is spoken ("quarter to four"). */
export {
  ClockFace,
  clockWords,
  clockParts,
  dayPart,
  romanHour,
  CLOCK_FACE_STYLES,
  type ClockFaceProps,
  type ClockFaceStyle,
  type ClockHands,
  type ClockMarks,
  type ClockNumbers,
  type ClockNumerals,
  type ClockParts,
  type ClockWordsOptions,
} from "./components/clock-face";
/** A digital clock showing one time (seven segments, flip tiles or plain figures); `digitalTime` writes it ("3:45 pm"). */
export {
  DigitalClock,
  digitalTime,
  DIGITAL_CLOCK_STYLES,
  type DigitalClockProps,
  type DigitalClockStyle,
  type DigitalTimeOptions,
} from "./components/digital-clock";
/** A shape cut into parts with some shaded, the picture of a fraction; `fractionWords` says one ("three quarters"). */
export {
  FractionShape,
  FRACTION_OUTLINES,
  fractionParts,
  fractionWords,
  type FractionCut,
  type FractionOutline,
  type FractionShapeProps,
} from "./components/fraction-shape";
/** Dots drawn where a counting round puts them: a line, an array, a circle or a scatter, each given as points. */
export { DotArrangement, type DotArrangementProps, type DotPoint } from "./components/dot-arrangement";
/** A ten frame, or two, with dots filled top row first: a number to ten (or twenty) as five and some more. */
export { TenFrame, tenFrameWords, type TenFrameProps } from "./components/ten-frame";
export { Rekenrek, rekenrekWords, type RekenrekProps } from "./components/rekenrek";
export {
  BlockDiagram,
  CountTable,
  countChartWords,
  type BlockDiagramProps,
  type CountChartRow,
  type CountTableProps,
} from "./components/count-chart";
export { NumberLine, type NumberLineJump, type NumberLineMark, type NumberLineProps } from "./components/number-line";
export { NumberBond, numberBondWords, type NumberBondProps } from "./components/number-bond";
/** An array of dots, rows by columns, with a control that turns it on its side: multiplication as a rectangle. */
export { ArrayGrid, arrayWords, type ArrayGridProps } from "./components/array-grid";
/** A written addition or subtraction in place-value columns, with carries, borrows and an answer row to fill in. */
export { ColumnSum, columnSumTermsWords, columnSumWords, type ColumnSumProps } from "./components/column-sum";
/** A whole as one bar over its parts, widths in proportion, with one number hidden and the relational equals under it. */
export { BarModel, barModelWords, type BarModelProps } from "./components/bar-model";
/** A brick number pyramid where each brick equals the sum of the two directly beneath it. */
export {
  NumberPyramid,
  numberPyramidWords,
  type NumberPyramidCellState,
  type NumberPyramidProps,
} from "./components/number-pyramid";
/** Directed sequence of numbers linked by arithmetic arrow operations (`+`, `-`, `*`, `/`) with hidden nodes. */
export {
  OperationChain,
  operationChainWords,
  type OperationChainOp,
  type OperationChainProps,
} from "./components/operation-chain";
/** Row of arithmetic sequence terms separated by commas with interactive slots for whole numbers or tenths. */
export { NumberSequence, numberSequenceWords, type NumberSequenceProps } from "./components/number-sequence";
/** Single-unknown integer equation board with given operands, typographic operator, and interactive missing slot. */
export {
  MissingEquation,
  missingEquationWords,
  type MissingEquationOp,
  type MissingEquationProps,
} from "./components/missing-equation";
/** Adjacent numbers separated by `<`, `=` or `>` sign pickers (React Aria `ToggleButtonGroup`) or read-only sign boxes. */
export {
  ComparisonSigns,
  comparisonSignsWords,
  type ComparisonSign,
  type ComparisonSignsProps,
} from "./components/comparison-signs";
/** Addition/subtraction fact-family equation builder over three related numbers with inline operator toggles and number chips. */
export {
  FactFamily,
  factFamilyWords,
  type FactFamilyEquation,
  type FactFamilyOp,
  type FactFamilyProps,
  type FactFamilySlot,
} from "./components/fact-family";
/** Equal-area subdivided fraction shading grid(s) supporting up to 36 cells and 3 distinct arrangements. */
export {
  FractionShading,
  fractionShadingGrid,
  fractionShadingWords,
  type FractionShadingProps,
} from "./components/fraction-shading";
/** Typed dispatcher mapping `strata_python.maths` / `RoundTemplate` stimulus payloads onto interactive boards. */
export {
  BUILT_IN_STIMULUS_KINDS,
  ExerciseBoard,
  MepMathsBoard,
  type BarModelResponse,
  type BarModelStimulus,
  type ColumnAdditionResponse,
  type ColumnAdditionStimulus,
  type ComparisonSignsResponse,
  type ComparisonSignsStimulus,
  type CustomExerciseStimulus,
  type ExerciseBoardProps,
  type ExerciseBoardRegistry,
  type ExerciseBoardRenderer,
  type ExerciseBoardRendererProps,
  type ExerciseInputContext,
  type ExerciseStimulus,
  type ExerciseVerdict,
  type FactFamilyResponse,
  type FactFamilyStimulus,
  type FractionShadingResponse,
  type FractionShadingStimulus,
  type MepMathsBoardProps,
  type MepMathsResponse,
  type MepMathsResponseMap,
  type MepMathsStimulus,
  type MissingEquationResponse,
  type MissingEquationStimulus,
  type NumberPyramidResponse,
  type NumberPyramidStimulus,
  type NumberSequenceResponse,
  type NumberSequenceStimulus,
  type OperationChainResponse,
  type OperationChainStimulus,
} from "./components/exercise-board";
/** Renders `strata_python.templates.VerificationReport` JSON with summary metrics, step stats, and filterable issues. */
export {
  VerificationReportView,
  type VerificationIssue,
  type VerificationIssueSeverity,
  type VerificationIssueStage,
  type VerificationReport,
  type VerificationReportViewProps,
  type VerificationStepStats,
  type VerifyMode,
} from "./components/verification-report-view";
/** Human-gated lifecycle review and publish panel (and immutable revision list) for `RoundTemplate` records. */
export {
  TemplateProvenanceBadge,
  TemplatePublishPanel,
  TemplateRevisionList,
  templateReviewProvenance,
  type TemplateAuthor,
  type TemplateProvenanceBadgeProps,
  type TemplatePublishPanelProps,
  type TemplateReviewProvenance,
  type TemplateReviewSummary,
  type TemplateRevision,
  type TemplateRevisionListProps,
  type TemplateStatus,
  type TemplateSummary,
  type TemplateTrialMeta,
  type TemplateTrialStage,
} from "./components/template-publish-panel";
/** WIP-capped, easiest-first canary trial queue overview and actions for `RoundTemplate` records. */
export {
  TemplateTrialQueue,
  type TemplateTrialEntry,
  type TemplateTrialQueueItem,
  type TemplateTrialQueueProps,
} from "./components/template-trial-queue";
/** A thermometer, a measuring jug and a scale's dial: marked scales read between their marks, or set by the learner. */
export {
  MeasuringJug,
  ScaleDial,
  Thermometer,
  capacityWords,
  massWords,
  temperatureWords,
  type MeasuringJugProps,
  type ScaleDialProps,
  type ThermometerProps,
} from "./components/measure-dials";
/** A grid you stamp onto, with an optional mirror line and a target to copy: patterns, symmetry and copying a shape on a grid. */
export { StampGrid, stampCell, type Stamp, type StampCells, type StampGridProps } from "./components/stamp-grid";
/** A shape folded on its line of symmetry, and a figure made of smaller shapes. */
export {
  FoldMirror,
  ShapeFigure,
  foldMatches,
  foldMisses,
  type FigurePiece,
  type FoldMirrorProps,
  type ShapeFigureProps,
} from "./components/shape-figures";
/** A chart the learner builds a count at a time, as tally marks, a pictogram, a block diagram or a table. */
export {
  ChartBuilder,
  bump,
  type ChartBuilderProps,
  type ChartCategory,
  type ChartKind,
} from "./components/chart-builder";
/** A picture with named regions, each a real button clipped to its shape: tap the one asked for (a map, a body, a flower). */
export { Hotspots, type HotspotRegion, type HotspotShape, type HotspotsProps } from "./components/hotspots";
/** Mute, lock and volume for one timeline lane, each named for its track: the usual `TimelineLane` `header`. */
export { TrackHeader, type TrackHeaderProps } from "./components/track-header";
/** A book, closed or open, whose cover, spine, title, picture, words, letters and full stops are tappable by id: the print-concepts round. */
export {
  BookScene,
  ANGLES_SHOWING,
  CLOSED_ANGLES,
  OPEN_ANGLES,
  BOOK_LINE_CHARS,
  BOOK_MAX_LINES,
  bookPartKind,
  bookParts,
  type BookAngle,
  type BookPartKind,
  type BookSceneProps,
} from "./components/book-scene";
/** Cards placed round a ring in a cyclic order (seasons, life cycles, the year), with the way round drawn; two taps put a card in a slot. */
export { CycleWheel, slotCentre, type CycleWheelProps } from "./components/cycle-wheel";
export {
  playTone,
  StepSequencer,
  BeatTap,
  PitchLadder,
  scoreTaps,
  type SequencerRow,
  type StepSequencerProps,
  type TapScore,
  type BeatTapProps,
  type LadderTone,
  type PitchLadderProps,
} from "./components/music";
export { Experiment, SinkFloat, type ExperimentProps, type SinkFloatItem } from "./components/experiment";
export { ColourMixer, mixOf, type ColourMixerProps, type Paint, type PaintMix } from "./components/colour-mixer";
export {
  shadowOf,
  SunShadow,
  Magnets,
  PlantGrowth,
  type SunShadowProps,
  type MagnetItem,
  type PlantOutcome,
  type PlantGrowthProps,
} from "./components/science-scenes";
export { DotGrid, dotWords, type Dot, type DotGridProps } from "./components/dot-grid";
/** A character on a grid with a goal, walls and pits: the board a program runs on, or a simple map with a key and a compass. */
export { GridWorld, gridWorldWords, type GridCell, type GridWorldProps, type Heading } from "./components/grid-world";
/** A program built from picture tiles: forward, turn, and a repeat block that holds steps. */
export {
  ProgramTray,
  addStep,
  programOf,
  tileCount,
  type ProgramTrayProps,
  type SimpleStep,
  type TrayStep,
} from "./components/program-tray";
/** Groups of pictures, bunched or spread, and rows of pictures with gaps and a "?" slot. */
export {
  PictureGroup,
  PictureRow,
  PictureRows,
  groupBox,
  groupCells,
  type GroupCell,
  type GroupSpread,
  type PictureGroupProps,
  type PictureRowProps,
  type PictureRowsProps,
} from "./components/picture-group";
export { TallyMarks, tallyWords, type TallyMarksProps } from "./components/tally-marks";
export { Picture, PictureSources, type PictureProps, type PictureSource } from "./components/picture";
export {
  EtchAssetsProvider,
  EtchImage,
  useBulkAssetUrl,
  useEtchAssets,
  type BulkAssetUrlState,
  type EtchAssetsProviderProps,
  type EtchImageProps,
} from "./components/etch-assets";
export {
  BUNDLE_MAGIC,
  BUNDLE_MEDIA_TYPE,
  BUNDLE_VERSION,
  createBulkEtchFetch,
  isBundleableEtchPath,
  packBundle,
  unpackBundle,
  type BulkEtchFetch,
  type BulkEtchFetchOptions,
  type BundleEntry,
  type FetchLike,
} from "./lib/etch-bundle";
export {
  createBulkAssetUrls,
  type AssetUrlLease,
  type BulkAssetUrls,
  type BulkAssetUrlsOptions,
} from "./lib/etch-assets";
export { ALIASES as PICTURE_ALIASES, pictureRef, type PictureRef, type PictureSet } from "./lib/pictures";
export { BaseTenBlocks, baseTenWords, type BaseTenBlocksProps } from "./components/base-ten-blocks";
export { EqualGroups, equalGroupsWords, type EqualGroupsProps } from "./components/equal-groups";
export { Pictogram, pictogramWords, type PictogramProps, type PictogramRow } from "./components/pictogram";
/** One clock, analogue or digital, chosen by its face. */
export { Clock, CLOCK_STYLES, isDigitalStyle, type ClockProps, type ClockStyle } from "./components/clock";
/** A clock whose hands are dragged, pressed or keyed to a time, geared as a real clock's are. */
export {
  SetClock,
  hourAt,
  minutesAt,
  moveMinuteHand,
  stepMinuteHand,
  type ClockTime,
  type SetClockProps,
} from "./components/set-clock";

/** A UK coin or note drawn with its outline, metal and value; `moneyWords(20)` is "20p". */
export { COINS, coinOutline, Money, moneyWords, NOTES, type MoneyProps, type MoneyValue } from "./components/money";

/** A 3-D shape drawn with its faces shaded and hidden edges dashed; `solidWords("cube")` is "a cube". */
export { Solid, SOLID_SHAPES, solidWords, type SolidProps, type SolidShape } from "./components/solid";

/** A glass filled to a level, from empty to full; `fillWords(0.5)` is "half full". */
export { FillLevel, fillWords, type FillLevelProps } from "./components/fill-level";

/** A balance with a picture in each pan, tipped toward the heavier side or level. */
export { Balance, type BalanceProps, type BalanceSide } from "./components/balance";

/** Something drawn to a length (a ribbon, a pencil or cubes) on a frame shared by every bar compared. */
export { LengthBar, type LengthBarProps, type LengthLook } from "./components/length-bar";

/** An arrow pointing one of four ways with a turn drawn round it; `turned` and `turnWords` work a turn out and say it. */
export {
  FACINGS,
  TurnArrow,
  turned,
  turnWords,
  type Facing,
  type Turn,
  type TurnArrowProps,
} from "./components/turn-arrow";

/** A national flag drawn to its official proportions and colours; `flagWords` says whose. */
export { Flag, FLAG_CODES, flagWords, type FlagCode, type FlagProps } from "./components/flag";
/** A flat shape built from its definition: circle, regular polygon, quadrilaterals, triangles and star. */
export {
  FlatShape,
  FLAT_SHAPES,
  flatShapeWords,
  type FlatShapeKind,
  type FlatShapeProps,
} from "./components/flat-shape";
/** A ruler marked in centimetres or inches; `rulerWords` says one. */
export {
  Ruler,
  RULER_DIVISIONS,
  rulerWords,
  type RulerProps,
  type RulerThing,
  type RulerUnit,
} from "./components/ruler";

/** Input for an uncertain or partial ISO date (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) with an optional approximate toggle. */
export {
  formatPartialDate,
  parsePartialDate,
  PartialDateField,
  type PartialDateFieldProps,
  type PartialDateParseResult,
  type PartialDatePrecision,
  type PartialDateValue,
} from "./components/partial-date-field";

/** Shared scales, Pareto frontier and quantile helpers for scientific and evaluation charts. */
export {
  CHART_COLOURS,
  chartColour,
  deterministicJitter,
  ecdfPoints,
  niceScale,
  paretoFrontier,
  summarizeDistribution,
  type AxisDirection,
  type DistributionSummary,
  type FrontierPoint,
  type NiceScale,
} from "./lib/eval-charts";

/** Horizontal paired-effect forest plot with confidence intervals, minimum-effect band, guards and verdicts. */
export { ForestPlot, type ForestGuard, type ForestPlotProps, type ForestRow } from "./components/forest-plot";

/** 2D trade-off scatter plot with automatic Pareto frontier, switchable axes and category shapes. */
export {
  ScatterFrontier,
  type ScatterAxisOption,
  type ScatterFrontierProps,
  type ScatterPoint,
  type ScatterQuadrants,
} from "./components/scatter-frontier";

/** Interactive specimen / A/B showcase deck with pill tabs, prev/next controls and optional auto-advance. */
export { SpecimenDeck, type SpecimenDeckProps, type SpecimenSlide } from "./components/specimen-deck";

/** Per-item outcome distribution (Strip + IQR box plot and ECDF toggle) with explicit missing counts. */
export {
  MetricDistribution,
  type DistributionItem,
  type DistributionMode,
  type DistributionSeries,
  type MetricDistributionProps,
} from "./components/metric-distribution";

/** Candidate-by-slice breakdown table with performance tinting, deltas vs baseline and low-N flagging. */
export {
  SliceMatrix,
  type SliceCell,
  type SliceColumn,
  type SliceMatrixProps,
  type SliceRow,
} from "./components/slice-matrix";

/** Interactive classification confusion or judge-agreement matrix with row-normalised percentages. */
export { ConfusionMatrix, type ConfusionMatrixProps, type ConfusionSummaryStat } from "./components/confusion-matrix";

/** Head-to-head pairwise preference matrix with explicit missing cells and opposing win/tie/loss bar. */
export {
  PreferenceMatrix,
  type PreferenceCandidate,
  type PreferenceMatrixProps,
  type PreferencePair,
  type PreferenceSelection,
} from "./components/preference-matrix";

/** Multi-stage pipeline and architecture flow diagram with parallel lane support and timing/cost summary. */
export {
  PipelineDiagram,
  type PipelineDiagramProps,
  type PipelineMetric,
  type PipelineStage,
  type PipelineStep,
  type PipelineSummaryItem,
} from "./components/pipeline-diagram";

/** 1–5 moment rating buttons (with keyboard shortcuts) and cut-aware rating line graph over a media timeline. */
export { MomentRatingTrack, type MomentRatingTrackProps } from "./components/moment-rating-track";
export {
  cutsOf,
  buildRatingSegments,
  ratingAt,
  type CutRange,
  type RatingPoint,
  type RatingSegment,
} from "./components/rating-curve";

/** Async button that fetches a binary resource from `getUrl()` and downloads it as a file. */
export {
  DownloadActionButton,
  filenameFromDisposition,
  currentTimeOf,
  type DownloadActionButtonProps,
} from "./components/download-action-button";

export { nextCount, type MediaNext, type MediaNextChoice } from "./components/media-next";

/** A box to print a number or word in by hand, read on the device. */
export { HandwritingBox, type HandwritingBoxProps } from "./components/handwriting-box";
export {
  GridWorkBoard,
  type GridAt,
  type GridPlacement,
  type GridTemplate,
  type GridWorkBoardProps,
  type GridWorkResponse,
  type GridWorkStimulus,
} from "./components/grid-work";
export type { GridDrawItem, GridFigure, GridShadeItem, GridShownLine } from "./components/grid-work-sheets";
export type { Lattice, LatticeFigureData, LatticePoint, LatticeSegment } from "./components/grid-lattice";
export {
  /** Pieces to drag, turn and flip, or a floor to tile. */
  ArrangePiecesBoard,
  type ArrangePiecesBoardProps,
  type ArrangePiecesResponse,
  type ArrangePiecesStimulus,
  type FloorTile,
  type PiecePose,
} from "./components/arrange-pieces-board";
export {
  /** Dots to join, shapes to cut and edges to colour. */
  DrawCutBoard,
  type DrawCutBoardProps,
  type DrawCutStimulus,
} from "./components/draw-cut-board";
export {
  /** A centimetre ruler to drag and turn over lines and shapes. */
  RulerBoard,
  type RulerBoardProps,
  type RulerBox,
  type RulerDrawLine,
  type RulerFigure,
  type RulerStimulus,
} from "./components/ruler-board";
export {
  /** Mirror lines to draw, designs to colour and a piece to mirror. */
  SymmetryBoard,
  type SymmetryBoardProps,
  type SymmetryStimulus,
  type SymmetryAxesStimulus,
  type SymmetryDesignStimulus,
  type SymmetryPieceStimulus,
} from "./components/symmetry-board";
export type { GeoEvent, GeoPoint, GeoResponse } from "./components/geo-sheet";
export { MirrorFoldBoard, type MirrorFoldBoardProps, type MirrorFoldStimulus } from "./components/mirror-fold";
/** A sheet to draw on with a pen, finger or mouse, painted on canvas so the ink keeps up with the hand. */
export { SketchPad, eraserBrush, type SketchPadProps, type SketchStamp } from "./components/sketch-pad";
export { drawingToPng, loadStamp, paintStroke } from "./lib/ink";
export {
  /** Collects the raw samples and actions of something drawn. */
  createInkRecorder,
  /** A recording's ink as a `Drawing`. */
  inkDrawing,
  /** How long a recording takes to play. */
  inkDuration,
  /** A recording's ink as drawing strokes. */
  inkStrokes,
  /** A recording with the waits between events cut short. */
  paceInk,
  /** The contacts that are ink at a time in a recording. */
  replayInk,
  type InkContact,
  type InkEvent,
  type InkRecorder,
  type InkRecording,
  type InkSample,
  type NewInkEvent,
} from "./lib/ink-recording";
/** The big colour, brush-size and picture-tile choosers of a painting toolbar. */
export { SwatchPicker, SizePicker, TilePicker, type Swatch, type DotSize, type Tile } from "./components/paint-pickers";
/** The picture, pen and game `stimulus.kind` values `ExerciseBoard` draws, their payload union, and how a `game_engine` round is played. */
export {
  BranchingArrowsBoard,
  ClassificationBoard,
  FoldLinesBoard,
  NumberGridBoard,
  PrimeListBoard,
  FactorListBoard,
  MissingDigitBoard,
  foldAngleAt,
  type BranchingArrowsStimulus,
  type ClassificationResponse,
  type ClassificationStimulus,
  type FoldLinesResponse,
  type FoldLinesStimulus,
  type MissingNumbersResponse,
  type NumberGridStimulus,
  type PrimeListResponse,
  type PrimeListStimulus,
  type FactorListResponse,
  type FactorListStimulus,
  type MissingDigitResponse,
  type MissingDigitStimulus,
} from "./components/sorting-boards";
export {
  NumberOrderBoard,
  PlaceValueBoard,
  RomanNumeralsBoard,
  MeasurementConversionBoard,
  ShapePropertiesBoard,
  type NumberOrderStimulus,
  type NumberOrderResponse,
  type PlaceValueStimulus,
  type PlaceValueResponse,
  type RomanNumeralsStimulus,
  type RomanNumeralsResponse,
  type MeasurementConversionStimulus,
  type MeasurementConversionResponse,
  type ShapePropertiesStimulus,
  type ShapePropertiesResponse,
} from "./components/number-boards";
export { MEP_BOARD_KINDS, type ExerciseGame, type MepBoardStimulus } from "./components/exercise-mep-boards";
/** Tells a verdict that is neither right nor wrong (`answered`, `review`, `unsure`, `unscored`) from a wrong one, and words it. */
export { isUnjudged, unjudgedMessage } from "./lib/verdict";
/** The props every picture-question board takes. */
export { type QuestionBoardProps } from "./components/question-frame";
/** Arrows between numbers with blank numbers and blank labels to fill. */
export {
  type ArrowSign,
  type ArrowDiagramStimulus,
  type ArrowDiagramResponse,
  type ArrowDiagramBoardProps,
  emptyArrowDiagramResponse,
  ArrowDiagramBoard,
} from "./components/arrow-diagram";
/** Calendar, month, season and date questions. */
export {
  type CalendarDaysStimulus,
  type CalendarEvent,
  type CalendarDaysResponse,
  monthWeeks,
  type CalendarDaysBoardProps,
  CalendarDaysBoard,
} from "./components/calendar-days";
/** Coins to group, total, pair, move, split and share. */
export {
  type CoinModelCoin,
  type CoinModelStimulus,
  type CoinModelResponse,
  type CoinModelBoardProps,
  emptyCoinModelResponse,
  CoinModelBoard,
} from "./components/coin-model";
/** Count, total and compare things, and put signs between them. */
export {
  type ComparisonCountItem,
  type ComparisonCountStimulus,
  type ComparisonCountResponse,
  type ComparisonCountBoardProps,
  ComparisonCountBoard,
} from "./components/comparison-count";
export { type EquationComposerStimulus, type EquationComposerPanel } from "./components/equation-composer";
/** A picture and tile rows to write its number sentences. */
export {
  type EquationFromPictureStimulus,
  type EquationFromPictureResponse,
  type EquationFromPictureBoardProps,
  EquationFromPictureBoard,
} from "./components/equation-from-picture";
export type { StatedStimulus } from "./components/stated-composer";
/** A dot-card or dice game: the board, and the game as a round. */
export {
  type GameSpace,
  type GameView,
  type GameAction,
  type GameRecount,
  type StampedGameAction,
  type GameEngineStimulus,
  type GameEngineResponse,
  type GameBoardProps,
  GameBoard,
  type GameEngineBoardProps,
  gameResponse,
  GameEngineBoard,
} from "./components/game-board";
/** Numbers, signs or pairs that make comparison statements true. */
export {
  type InequalityExpr,
  type InequalitySign,
  type InequalityVar,
  type InequalitySetStimulus,
  type InequalitySetResponse,
  type InequalitySetBoardProps,
  emptyInequalityResponse,
  inequalityText,
  InequalitySetBoard,
} from "./components/inequality-set";
/** Counters, coins, cards and matchsticks placed on a board. */
export {
  type ManipulativeItem,
  type ManipulativeZone,
  type StickSlot,
  type ManipulativesStimulus,
  type ManipulativeEvent,
  type ManipulativesResponse,
  type ManipulativesVerdict,
  type ManipulativesBoardProps,
  manipulativeName,
  ManipulativesBoard,
} from "./components/manipulatives";
/** Order, measure, mark and pour: questions about length, mass, capacity and time. */
export {
  type MeasureCompareStimulus,
  type MeasureCompareResponse,
  type MeasureCompareBoardProps,
  MeasureCompareBoard,
} from "./components/measure-compare";
export { type BoxDrawing } from "./components/measure-parts";
/** Mark, label, colour and jump along number lines, with the event replay. */
export {
  type NumberLineTask,
  type NumberLineShape,
  type NumberLineSpec,
  type NumberLineMarkingStimulus,
  type NumberLineJoin,
  type NumberLineMarkingResponse,
  type NumberLineEvent,
  type NumberLineDemo,
  type NumberLineMarkingBoardProps,
  emptyNumberLineResponse,
  applyNumberLineEvent,
  replayNumberLineEvents,
  numberLineLayout,
  snapToTick,
  NumberLineMarkingBoard,
} from "./components/number-line-marking";
/** An open question answered by choice, typing, speech, a table of blanks or "I did it". */
export {
  type OpenAnswerSlot,
  type RubricStimulus,
  type RubricResponse,
  type RubricVerdict,
  type OpenAnswerBoardProps,
  OpenAnswerBoard,
} from "./components/open-answer";
export { type DrawnStroke } from "./components/drawing-answer";
/** A script's spoken questions, said into the microphone or confirmed by an adult. */
export {
  type SpokenTurnStimulus,
  type SpokenAnswerStimulus,
  type SpokenTurnResponse,
  type SpokenEvent,
  type SpokenAnswerResponse,
  type SpokenTurnResult,
  type SpokenAnswerBoardProps,
  SpokenAnswerBoard,
} from "./components/spoken-answer";
/** Split a whole into parts and write its facts. */
export {
  type PartWholeStimulus,
  type PartWholeResponse,
  type PartWholeBoardProps,
  emptyPartWholeResponse,
  PartWholeBoard,
} from "./components/part-whole";
/** A map of junctions and roads to trace, choose on and count. */
export {
  type PathNode,
  type PathEdge,
  type PathCountStimulus,
  type PathCountResponse,
  type PathCountEvent,
  walkCounts,
  SNAP_RADIUS,
  pathJoined,
  traceStep,
  snapTrace,
  type PathMapProps,
  PathMap,
  type PathCountBoardProps,
  PathCountBoard,
  type PathRoads,
} from "./components/path-count";
/** A drawn map of wide roads between places: a road or a place is pressed itself, and a picture can walk one. */
export {
  RoadMap,
  roadPath,
  type RoadMapProps,
  type RoadMapPlace,
  type RoadMapRoad,
  type RoadMapScenery,
} from "./components/road-map";
/** Carry on a pattern of pictures, tokens, cells or strokes. */
export {
  type PatternItem,
  type PatternContinueStimulus,
  type PatternContinueResponse,
  patternItemName,
  type PatternContinueBoardProps,
  PatternContinueBoard,
} from "./components/pattern-continue";
/** Keep different ways of sharing, picking, paying or splitting, or write take-away chains. */
export {
  type CombinationWay,
  type CombinationsStimulus,
  type CombinationsResponse,
  type CombinationsBoardProps,
  CombinationsBoard,
} from "./components/combinations";
export { type CombinationItem, combinationItemName } from "./components/combinations-art";
export { type ChainRow } from "./components/combinations-chain";
/** Patterns that grow, change one thing at a time, follow a rule or are one's own. */
export {
  type GrowingPatternStimulus,
  type GrowingPatternResponse,
  type GrowingPatternBoardProps,
  GrowingPatternBoard,
} from "./components/growing-pattern";
export { type GrowingPiece, growingPieceName } from "./components/growing-pieces";
export { type RuleStep } from "./components/growing-rule";
/** A printed scene to draw, colour, stamp, ring and join on. */
export {
  type PenCanvasObject,
  type PenCanvasTool,
  type PenCanvasStimulus,
  type PenCanvasFeedback,
  type PenCanvasProps,
  PenCanvas,
  type PenCanvasTask,
  PenCanvasBoard,
  type SheetPoint,
} from "./components/pen-canvas";
/** A described picture whose things can be tapped and dragged. */
export {
  type PictureSceneProps,
  sceneNodeName,
  PictureScene,
  type PictureSceneStimulus,
  type PictureSceneBoardProps,
  PictureSceneBoard,
} from "./components/picture-scene";
/** The scene description `PictureScene` draws, its geometry, and the replay of what was done to it. */
export {
  type SceneNodeType,
  type SceneColour,
  type ScenePoint,
  type SceneBox,
  type SceneNode,
  type SceneData,
  type SceneGroup,
  type ScenePointerType,
  type SceneEvent,
  type SceneState,
  SCENE_VIEW,
  polygonPoints,
  cubeExtent,
  sceneDims,
  lineEnds,
  sceneBBox,
  sceneDepth,
  sceneHitSize,
  sceneHit,
  clampAt,
  sceneDropAt,
  applySceneState,
  replaySceneEvents,
  snapRuler,
  sceneFromGroups,
} from "./lib/scene";
/** The `canvas` response a pen sheet records: events, replay, undo and the server's limits. */
export {
  type CanvasPoint,
  type CanvasEvent,
  type NewCanvasEvent,
  type CanvasResponse,
  CANVAS_LIMITS,
  type CanvasSheet,
  replayCanvas,
  undoable,
  recordPoints,
  canvasFull,
  type CanvasEventBase,
  type CanvasEventOf,
} from "./lib/canvas-events";
/** Positions, order and ordinals. */
export {
  type PositionOrdinalItem,
  type PositionOrdinalStimulus,
  type PositionOrdinalEvent,
  type PositionOrdinalResponse,
  type PositionOrdinalBoardProps,
  PositionOrdinalBoard,
} from "./components/position-ordinal";
/** A rule's table and tile rows to rewrite it. */
export {
  type RuleRewriteStimulus,
  type RuleRewriteResponse,
  type RuleRewriteBoardProps,
  emptyRuleRewriteResponse,
  RuleRewriteBoard,
} from "./components/rule-rewrite";
/** Step rules: next terms, the step, and how many. */
export {
  type SequenceRuleStimulus,
  type StepSign,
  type StepLabel,
  type SequenceRuleResponse,
  type SequenceRuleBoardProps,
  emptySequenceRuleResponse,
  SequenceRuleBoard,
} from "./components/sequence-rule";
/** Sides, corners, classes, symmetry and building shapes. */
export {
  type ShapeAttributesStimulus,
  type ShapeAttributesResponse,
  type ShapeAttributesBoardProps,
  ShapeAttributesBoard,
  type AttributeShape,
  type ShapeCell,
  type FigureCell,
} from "./components/shape-attributes";
/** A story read aloud with boxes, sum choices or sharing columns. */
export {
  type WordProblemStoryStimulus,
  type WordProblemActOut,
  type WordProblemStepAnswer,
  type WordProblemStoryResponse,
  type WordProblemStoryBoardProps,
  WordProblemStoryBoard,
} from "./components/word-problem-story";
/** A clock to set to a time (`manipulatives` `variant="clock"`, `clock_set`). */
export {
  ClockSetBoard,
  type ClockSetBoardProps,
  type ClockSetStimulus,
  type ClockSetResponse,
  type ClockSetEvent,
} from "./components/clock-set";
/** The number and shape guessing game (`game_engine` `guess` rules). */
export {
  GuessBoard,
  guessQuestionText,
  type GuessBoardProps,
  type GuessView,
  type GuessShape,
  type GuessQuestion,
  type GuessAction,
  type StampedGuessAction,
} from "./components/guess-board";
/** A shape to build and count with coloured rods (`manipulatives` `mode: "rods"`). */
export {
  RodBuildBoard,
  replayRodEvents,
  type RodBuildBoardProps,
  type RodsStimulus,
  type RodsResponse,
  type RodEvent,
  type Rod,
} from "./components/rod-build";
/** Unit cubes to build or count (`manipulatives` `mode: "cubes"`). */
export {
  CubeBuildBoard,
  cubePicture,
  type CubeBuildBoardProps,
  type CubesStimulus,
  type CubesResponse,
  type CubeEvent,
  type CubePicture,
} from "./components/cube-build";

// Lists, small interactions and product puzzles (MEP).
export { BasketAdditionsBoard, type BasketStimulus, type BasketResponse } from "./components/basket-additions";
export { ChanceListsBoard, type ChanceListsStimulus, type ChanceListsResponse } from "./components/chance-lists";
export { HeardCountBoard, type HeardCountStimulus, type HeardCountResponse } from "./components/heard-count";
export { MarkCorrectBoard, type MarkCorrectStimulus, type MarkCorrectResponse } from "./components/mark-correct";
export {
  ValueEntryBoard,
  type ValueEntryBoardProps,
  type ValueEntryStimulus,
  type ValueEntryField,
  type ValueEntryArt,
  type ValueEntryInput,
  type ValueEntryItem,
  type ValueEntryTerm,
  type ValueEntryResponse,
} from "./components/value-entry";
export {
  DiagramEntryBoard,
  type DiagramEntryBoardProps,
  type DiagramEntryStimulus,
  type DiagramEntryField,
  type DiagramEntryInput,
  type DiagramEntryArt,
  type DiagramEntryHead,
  type DiagramEntryShape,
  type DiagramEntryEdge,
  type DiagramEntryNode,
  type DiagramEntryMark,
  type DiagramEntryValue,
  type DiagramEntryResponse,
  type DiagramEntryVerdict,
} from "./components/diagram-entry";
export { NumberCrosswordBoard, type CrosswordStimulus, type CrosswordResponse } from "./components/number-crossword";
export { OwnSortBoard, type OwnSortStimulus, type OwnSortResponse } from "./components/own-sort";
export {
  ProductPuzzlesBoard,
  type ProductPuzzleStimulus,
  type ProductPuzzleResponse,
} from "./components/product-puzzles";
export { RoundRouteBoard, type RoundRouteStimulus, type RoundRouteResponse } from "./components/round-route";
export {
  TimesComposer,
  type TimesComposerProps,
  type TimesStimulus,
  type TimesResponse,
} from "./components/times-composer";

/** A circuit to wire and switch on; the app says which lamps shine. */
export { CircuitBench, type CircuitBenchProps, type CircuitPart, type CircuitWire } from "./components/circuit-bench";
/** A food web drawn with arrows from food to eater, and what a change in a population does. */
export {
  FoodWeb,
  type FoodWebProps,
  type FoodArrow,
  type Organism,
  type PopulationEffect,
} from "./components/food-web";
/** A yes/no key built over specimen cards. */
export {
  BranchingKey,
  emptyKey,
  type BranchingKeyProps,
  type KeyFeature,
  type KeyName,
  type KeyNode,
  type KeySpecimen,
} from "./components/branching-key";
/** The particle picture of a solid, liquid or gas, set by the learner. */
export {
  ParticleBox,
  ParticleChange,
  ParticleModel,
  particlePositions,
  type ParticleBoxProps,
  type ParticleChangeProps,
  type ParticleModelProps,
  type ParticleSetting,
  type ParticleSettings,
} from "./components/particle-model";
export { DaylightModel, nightPath, orbitPoint } from "./components/daylight-model";
export type { DaylightModelProps, LongerDay, OrbitPlace } from "./components/daylight-model";
export { Globe, placeAt, projectPlace } from "./components/globe";
export type { GlobeMarker, GlobePlace, GlobeProps, GlobeView } from "./components/globe";
export { SoundMix } from "./components/sound-mix";
export type { MixSetting, SoundMixProps } from "./components/sound-mix";
export { WORLD_LAND } from "./components/world-land";
export { FileBrowser } from "./components/file-browser";
export { FileViewer } from "./components/file-viewer";
export {
  filesApi,
  type ArchiveContents,
  type FileDetails,
  type FileEntry,
  type FileKind,
  type FileListing,
  type FilesApi,
  type FileStream,
} from "./lib/files";
