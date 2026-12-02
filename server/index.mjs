import { mainMachineAllowed, conversationOwners, conversationOwnedBy, conversationStarterId, integrationIdentityMatches, redactAttributionTokens } from './lib/aiAccessPolicy.mjs'
import { createServer } from 'node:http'
import { aiDelegationNotificationStatus, withAiDelegationNotificationStatus } from './lib/aiDelegationNotifications.mjs'
import { createAiConversationRemoval, conversationRemovalError, readConversationArchiveState } from './lib/aiConversationRemoval.mjs'
import { chooseNewConversationMachine } from './lib/newConversationMachine.mjs'
import { createAiConversationConnection, conversationConnectionError } from './lib/aiConversationConnection.mjs'
import { createDocumentReadStore } from './lib/documentReadStore.mjs'
import { mapFields, referenceTargets, reviewMap, commentProjection, commentPage } from './lib/readProjections.mjs'
import { buildDocumentView, DOCUMENT_VIEWS } from '../mcp/documentViews.mjs'
import { imageCardLocalAccess } from '../mcp/imageAccess.mjs'
import { createDocumentTrashReview, DocumentTrashReviewError } from './lib/documentTrashReview.mjs'
import { completedDelegationIds, completedRequestReceipt, completedWorkspaceLeaseIds, referencedHistoryIds } from './lib/completedAiHistory.mjs'
import { saveHistoryCleanupBackup, pruneHistoryCleanupBackups, readCompletedJobResults } from './lib/historyCleanupBackup.mjs'
import { startRequestTiming } from './lib/requestTiming.mjs'
import { normalizeUntrackedMetaRecovery } from './lib/workspaceMetaRecovery.mjs'
import { createIntegrationRecoveryQueue, integrationRecoveryPending, integrationRecoveryPublicView } from './lib/aiIntegrationRecovery.mjs'
import { normalizeTrackedEolRecovery } from './lib/workspaceEolRecovery.mjs'
import { createAiDelegationRequestFailures, safeDelegationFailureMessage, withDelegationTaskCompletion } from './lib/aiDelegationRequestFailures.mjs'
import { aiRecordReferencesMaps, createAiDocumentRecordMap, removeAiDocumentRecords, aiDocumentDeletionBusy } from './lib/aiDocumentCleanup.mjs'
import { buildCardConversationStartPrompt, cardConversationStartError, createCardConversationStarts, explicitTargetConversationEvidence, isCardConversationWorkerWorkspace } from './lib/cardConversationStarts.mjs'
import { cardConversationHandoffBlockers, cardConversationHandoffBlockersSummary } from './lib/cardConversationHandoffBlockers.mjs'
import { createRuntimeLifecycle, installRuntimeShutdown } from './lib/runtimeLifecycle.mjs'
import { createStartupTiming } from './lib/startupTiming.mjs'
import { retryDispatchStatus, throwIfRuntimeStopping } from './lib/runtimeStopping.mjs'
import { createAiWorkspaceSettings } from './lib/aiWorkspaceSettings.mjs'
import { DEFAULT_CLAUDE_ACCOUNT_ID, claudeAccountRequestId, claudeAccountRoleForPurpose, createAiClaudeAccountPolicy, findClaudeAccount,
  formatAiAuthorName, normalizeClaudeAccounts, resolveClaudeAccountSelection, resolveExplicitClaudeAccount } from './lib/aiClaudeAccounts.mjs'
import { createAiDialogPreferences } from './lib/aiDialogPreferences.mjs'
import { createStorageResources, storageResourceError } from './lib/storageResources.mjs'
import { verifiedDoorayApprovalLink } from './lib/doorayApprovalLinkRepair.mjs'
import { createStorageBudget, currentStorageBudget, withStorageBudget, detachedStorageBudget, readBoundedBody } from './lib/storageBudget.mjs'
import { createStorageChanges } from './lib/storageChanges.mjs'
import { compareRevisionsNewestFirst, compressedRevisionFileName, decodeRevisionText, encodeRevisionBytes, rawRevisionFileName, revisionIdTime, selectRevisionFiles } from './lib/revisionFiles.mjs'
import { createStorageJournal, storageDigest, storagePhase, storageRequestError } from './lib/storageJournal.mjs'
import { backfillDailyBackupHistory } from './lib/dailyBackupHistory.mjs'
import { createDocumentReconstruction, reconstructionError } from './lib/documentReconstruction.mjs'
import { assertCoordinatorArchiveAllowed } from './lib/coordinatorArchive.mjs'
import { createReconstructionRequests } from './lib/documentReconstructionRequests.mjs'
import { createCardLayoutRequests } from './lib/cardLayoutRequests.mjs'
import {
  CrossDocumentCardMoveError,
  planCrossDocumentCardMove,
  rewriteMovedCardReferences,
} from './lib/crossDocumentCardMove.mjs'
import { createGroupProjects, documentRoot, DOCUMENT_COORDINATOR_INSTRUCTION } from './lib/groupProjects.mjs'
import { summarizeGroupContext } from './lib/groupContextSummary.mjs'
import { createDocumentGroupMetadata, documentGroupFields } from './lib/documentGroupMetadata.mjs'
import { createDoorayTransport } from './lib/doorayTransport.mjs'
import {
  buildGroupDocumentInstruction,
  containsApprovalEvidenceDuplicate,
  createGroupDocumentInstructionDispatchCoordinator,
  createGroupDocumentInstructionSignature,
  groupDocumentInstructionOperationId,
  groupDocumentInstructionPublicView,
  groupDocumentInstructionResponseBody,
  GROUP_DOCUMENT_INSTRUCTION_SCOPES,
  GROUP_DOCUMENT_INSTRUCTION_TYPES,
  isValidGroupDocumentInstructionId,
  legacyGroupDelegationCreationAllowed,
  normalizeGroupDocumentReplyTarget,
} from './lib/groupDocumentInstructions.mjs'
import { resolveGroupInstructionConversation, resolvePrimaryConversationPolicy, resolveAiDelegationPrimary, resolveAiDelegationMachineChange, assertAiDelegationPrimaryUnchanged } from './lib/aiPrimaryConversation.mjs'
import { createDoorayResponseIntegration } from './lib/doorayResponseIntegration.mjs'
import { createDoorayResponsePreferences } from './lib/doorayResponsePreferences.mjs'
import { AI_EXECUTION_APPROVAL_INSTRUCTION, GROUP_APPROVAL_INSTRUCTION, GROUP_AI_DELEGATION_FOLLOWUP_INSTRUCTION, AI_DELEGATION_FOLLOWUP_INSTRUCTION, AI_DELEGATION_REPORT_INSTRUCTION, AI_DELEGATION_RESULT_INSTRUCTION } from '../src/utils/aiApprovalInstructions.mjs'
import { MNP_CONTEXT_BOOTSTRAP_INSTRUCTION } from '../src/utils/aiContextInstructions.mjs'
import { applyMapContentPatch, MapContentPatchError } from '../src/utils/mapContentPatch.mjs'
import { ContentConditionError, assertLifecycle, assertReplacementConditions, conflict, digest, reviewContextToken, validateReviewContext,
  validateContentPreconditions, validateTextOperations, validateCommentCondition } from './lib/contentPreconditions.mjs'
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdir, open } from 'node:fs/promises'
import { hostname, networkInterfaces, tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { applyProgressRollup } from './lib/progressRollup.mjs'
import { projectReferenceNodeData } from './lib/referenceProjection.mjs'
import { detectReleasedWaitingItems } from './lib/waitingItems.mjs'
import { resolveAttributionWithoutToken, resolveScopedAttribution } from './lib/attributionScope.mjs'
import { readAionUiSubscriptionUsage } from './lib/aionUiSubscriptionUsage.mjs'
import { prependAiConversationSource, resolveConversationDisplay, resolveConversationSource } from './lib/aiConversationDisplay.mjs'
import { AI_CONVERSATION_CONTEXT_REUSE_GUARD_ENABLED, applyAiConversationDelegationModelPolicy, assessAiConversationContextHealth, isAiDelegationModelBlocked, normalizeAiConversationContextOverride, resolveAiConversationContextOverride } from './lib/aiConversationContextHealth.mjs'
import { blockedAiModelLabels, filterAutomatedAiAgents } from './lib/aiModelPolicy.mjs'
import {
  aiDelegationCardLevel,
  aiDelegationPolicyAdjustments,
  aiDelegationPolicySignature,
  aiDelegationPolicyView,
  applyAiDelegationPolicyRule,
  createAiDelegationPolicyStore,
  aiDelegationPolicy as defaultAiDelegationPolicy,
  aiDelegationPolicyPublicView,
  aiDelegationMachineOverridesPublicView,
  parseAiDelegationPolicyRequest,
  resolveAiDelegationPolicyRule,
} from './lib/aiDelegationPolicy.mjs'
import { AI_DELEGATION_RUNTIME_READY_TIMEOUT_MS, applyDelegationRuntimeSelection, delegationResumeRuntimePolicy, delegationRuntimeCandidateMatches, ensureDelegationRuntimePolicy } from './lib/aiDelegationRuntimePolicy.mjs'
import { aiDelegationStartupFailureInstruction, isAiDelegationStartupFailure, queuedDelegationFailureReportPatch } from './lib/aiDelegationStartupFailure.mjs'
import { createRootHandoffPlan, buildRootHandoffRequest, rootHandoffDocumentMatches, upgradeRootHandoffHash } from './lib/rootConversationHandoff.mjs'
import { summarizeAiConversationMessages } from './lib/aiConversationMessageStatistics.mjs'
import { AiDelegationStatusLookupError, readAiDelegationDispatchStatus } from './lib/aiDelegationStatusLookup.mjs'
import { reconcileLostIntegrationWaits } from './lib/aiIntegrationWaitRecovery.mjs'
import { workspaceCheckpointInstruction, rejectedOversizedCheckpointRecoveryPatch } from './lib/aiWorkspaceCheckpointInstruction.mjs'
import {
  aiDelegationReadsChildOperation, aiDelegationRunnerRejectionPatch, isNewAiDelegationIdAllowed,
  isNewGroupDocumentInstructionIdAllowed, isRunnerOperationRejected, RUNNER_SAFE_ID_RULE,
} from './lib/runnerSafeIds.mjs'
import { aiDelegationReportArchived, aiDelegationReportArchivePending, createAiDelegationReportArchiver } from './lib/aiDelegationReportArchive.mjs'
import { AI_DELEGATION_RESULT_HASH_BASIS, aiDelegationFullResult, buildAiDelegationResultCapture } from './lib/aiDelegationResultCapture.mjs'
import { createAiParentWakeProcessor, recoverableLegacyParentWake } from './lib/aiParentWake.mjs'
import {
  acknowledgeAiDelegationReport,
  aiDelegationDeliveredReportPatch,
  aiDelegationStoredReportDeliveryPatch,
  aiDelegationReportStatus,
} from './lib/aiDelegationReports.mjs'
import {
  inactiveAiConversationRuntime,
  normalizeAionUiConversationRuntime,
  parseAionUiActiveConversationRuntimeSnapshot,
  unavailableAiConversationRuntime,
} from './lib/aionUiConversationRuntimes.mjs'
import {
  activeAiDelegationsForConversation,
  aiDelegationWaitPollDue,
  aiDelegationBlocksResume,
  aiDelegationClosureAvailability,
  aiDelegationDeletedTargetReleaseCandidate,
  aiDelegationTargetConversationMissing,
  laterCompletedDelegationForCard,
  reconcilePreservedReleaseClosures,
  aiDelegationRecoveryAvailability,
  aiDelegationBusyDispatchRejected,
  assertAiDelegationDatabaseRejection,
  aiDelegationBusyRecoveryOperation,
  rejectedAiDelegationRecoveryPatch,
  aiDelegationReportResult,
  aiDelegationLimitState,
  aiDelegationAttemptHistory,
  aiDelegationCanBeSupersededBy,
  aiDelegationIsTerminal,
  aiDelegationWorkPending,
  aiDelegationDisplayState,
  aiDelegationSucceeded,
  aiDelegationWorkspaceLeaseMatches,
  aiDelegationFinalizedOwnLease,
  aiDelegationLostCompletionResumable,
  aiDelegationSelectionFromSource,
  completedAiDelegationReplacement,
  createAiDelegationRequestSignature,
  explicitCompletionAiDelegationsForConversation,
  failedAiIntegrationRecoveryRuntime,
  formatAiConversationTitle,
  initialAiDelegationRuntime,
  isValidAiDelegationId,
  mergeAiDelegationSelections,
  nextAiDelegationWaitPoll,
  shouldReconcileAiDelegationChildWorkspace,
  AI_DELEGATION_COMPLETION_NOTIFICATION_TYPE,
} from './lib/aiDelegations.mjs'
import {
  detectImageAssetType,
  imageAssetMimeType,
  isValidImageAssetId,
  isValidImageNodeData,
} from './lib/imageAssets.mjs'
import {
  commentForResponse,
  createCommentContent,
  updateCommentContent,
} from './lib/commentContent.mjs'
import {
  DoorayTaskError,
  fetchDoorayCommentAuthor,
  fetchDoorayTaskPreview,
  fetchDoorayWikiPreview,
  isValidDoorayKnowledgeLinkData,
  loadDoorayApiConfig,
  parseDoorayTaskUrl,
  parseDoorayWikiUrl,
} from './lib/doorayTasks.mjs'
import {
  collectDoorayMentions,
  DOORAY_MENTION_KINDS,
  DOORAY_MENTION_MAX_RANGE_DAYS,
  DOORAY_MENTION_MAX_STORED_ITEMS,
  listDoorayMentionProjects,
  mergeDoorayMentionAcks,
  normalizeDoorayMentionRange,
  normalizeDoorayWebHostname,
  pruneDoorayMentionAcks,
} from './lib/doorayMentions.mjs'
import {
  AI_WORKSPACE_HISTORY_LIMIT,
  AI_WORKSPACE_MAX_LENGTH,
  normalizeAiWorkspaceHistory,
  rememberAiWorkspace,
  removeAiWorkspace,
} from '../src/utils/aiWorkspaceHistory.mjs'
import { SHARED_KNOWLEDGE_WRITE_INSTRUCTION, sharedKnowledgeMaxLength } from '../src/utils/sharedKnowledgePolicy.mjs'
import {
  aiConversationTitlePrefix,
  isAiConversationPurpose,
} from '../src/utils/aiConversationLaunch.mjs'
import {
  aiConversationIdsFromData,
  aiConversationLinkFromAionUiConversation,
  aiConversationLinksFromData,
  aggregateAiConversationRuntime,
  primaryAiConversationIdFromData,
  withAiConversationLink,
  isAiConversationLinked,
  normalizeAiConversationLink,
  removeAiConversationLink,
} from '../src/utils/aiConversations.mjs'
import {
  AionUiExternalLaunchPayloadError,
  createAionUiConversationWebUrl,
  createAionUiDesktopLaunchUrl,
  createAionUiWebLaunchUrl,
  normalizeAionUiExternalLaunchPayload,
  parseMindNProgressCompletionToken,
} from './lib/aionUiExternalLaunch.mjs'
import { createAionUiLaunchTracking } from './lib/aionUiLaunchTracking.mjs'
import {
  isLocalLoopbackRequest,
  localLoopbackRedirectLocation,
  normalizeClientAddress,
  normalizeSelectionDeviceAddress,
  requestClientAddress,
} from './lib/localLoopbackRedirect.mjs'
import { listWorkspaceDirectory, listWorkspaceRoots } from './lib/workspaceBrowse.mjs'
import { assertDoorayExecutionWorkspace, sameExecutionWorkspace } from './lib/doorayExecutionWorkspace.mjs'
import {
  aiDelegationNewWorkspace,
  aiDelegationResponseBody,
  aiDelegationStateReason,
} from './lib/aiDelegations.mjs'
import { verifyAiDelegationOriginalMessage } from './lib/aiDelegationDispatchRecovery.mjs'
import { AiDelegationSourceCompletionError, assertAiDelegationSourceCompletionLease, readAiDelegationSourceCompletionProof } from './lib/aiDelegationSourceCompletion.mjs'
import { readAiDelegationInterruptedProof } from './lib/aiDelegationInterruptedRecovery.mjs'
import { aiDelegationUnstartedWorkspaceEvidence } from './lib/aiDelegationUnstartedWorkspace.mjs'
import { buildSharedKnowledgeAudit } from './lib/sharedKnowledgeAudit.mjs'
import {
  GlobalSearchInputError,
  normalizeGlobalSearchRequest,
  searchGlobalContent,
} from './lib/globalSearch.mjs'
import {
  SubMachinePayloadError,
  distributedWorkTargets,
  ensureMainMachine,
  findMachine,
  machineManageableBy,
  machineTargetableBy,
  normalizeDistributedWorkSettings,
  normalizeMachineId,
  normalizeMachineRegistry,
  publicMachineRegistry,
  removeSubMachine,
  resolveDistributedWorkSettings,
  serializeMachineRegistry,
  setMachineToken,
  touchMachine,
  upsertSubMachine,
  verifyMachineToken,
} from './lib/subMachines.mjs'
import { MachineOperationError, MachineOperationQueue } from './lib/machineOperations.mjs'
import { MOBILE_PUSH_PATH, mobilePushTargets, resolveMobilePushTarget, sendMobilePush } from './lib/mobilePush.mjs'
import { authorizeRunnerMcpRequest } from './lib/runnerMcpAccess.mjs'
import { SESSION_MESSAGE_RELAY_PATH, normalizeSessionMessageRelayRequest, relaySessionMessage } from './lib/aiSessionMessageRelay.mjs'
import {
  MachinePairingError,
  MachinePairingStore,
  createAionUiRunnerPairingUrl,
} from './lib/machinePairings.mjs'
import {
  SharedKnowledgeMaintenanceError,
  buildSharedKnowledgeReviewContext,
  prepareSharedKnowledgeReviewBatch,
  verifySharedKnowledgeReviewChanges,
} from './lib/sharedKnowledgeMaintenance.mjs'
import {
  isValidSharedKnowledgeReview,
  normalizeMapSharedKnowledgeReviews,
  reconcileSharedKnowledgeReviews,
} from './lib/sharedKnowledgeReview.mjs'
import {
  WorkspacePoolIntegrationError,
  WorkspacePoolManager,
  WorkspacePoolUnavailableError,
  buildWorkspaceInstruction,
  checkpointCommitMessageExample,
  integrationStatusRetryReasonCode,
  integrationWorktreeDirtyMessage,
  integrationWorktreeDirtyReasonCode,
  resolveCommitAuthorAccount,
} from './lib/workspacePool.mjs'
import { RemoteWorkspacePool, UNSTARTED_RELEASE, remoteWorkspaceFacade } from './lib/remoteWorkspacePool.mjs'
import { INTEGRATION_REQUEUED } from './lib/remoteIntegrationFailure.mjs'

// 모든 import 평가가 끝난 시점부터 listen까지 단계별 시간을 기록한다.
const startupTiming = createStartupTiming()
const serverDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectDirectory = path.resolve(serverDirectory, '..')
const runtimeLifecycle = createRuntimeLifecycle()
let resolveRuntimeReady
const runtimeReady = new Promise((resolve) => { resolveRuntimeReady = resolve })
installRuntimeShutdown(async () => {
  await runtimeReady
  await runtimeLifecycle.stop(server, () => {
    for (const response of eventClients.keys()) response.end()
    eventClients.clear()
  })
})
const dataDirectory = path.resolve(String(process.env.MNP_DATA_DIR ?? '').trim() || path.join(serverDirectory, 'data'))
let documentReconstruction = null
const historyDirectory = path.join(dataDirectory, '_history')
const dailyBackupDirectory = path.join(dataDirectory, '_daily-backups')
const commentsDirectory = path.join(dataDirectory, '_comments')
const notificationsDirectory = path.join(dataDirectory, '_notifications')
const doorayMentionsDirectory = path.join(dataDirectory, '_dooray-mentions')
const imageAssetsDirectory = path.join(dataDirectory, '_assets')
const usersFile = path.join(dataDirectory, '_users.json')
const sessionsFile = path.join(dataDirectory, '_sessions.json')
const aiAttributionsFile = path.join(dataDirectory, '_ai-attributions.json')
const aiConversationAttributionsFile = path.join(dataDirectory, '_ai-conversation-attributions.json')
const aiConversationOriginsFile = path.join(dataDirectory, '_ai-conversation-origins.json')
const aiDelegationsFile = path.join(dataDirectory, '_ai-delegations.json')
const aiRequestReceiptsFile = path.join(dataDirectory, '_ai-request-receipts.json')
const cardMoveOperationsFile = path.join(dataDirectory, '_card-move-operations.json')
const groupDocumentInstructionsFile = path.join(dataDirectory, '_group-document-instructions.json')
const cardConversationStartsFile = path.join(dataDirectory, '_card-conversation-starts.json')
const workspacePoolStateFile = path.join(dataDirectory, '_workspace-pool.json')
const aiWorkspaceHistoriesFile = path.join(dataDirectory, '_ai-workspace-histories.json')
const machineRegistryFile = path.join(dataDirectory, '_machines.json')
const distributedWorkSettingsFile = path.join(dataDirectory, '_distributed-work-settings.json')
const integrationTokenFile = path.join(dataDirectory, '_integration-token')
const mapOrderFile = path.join(dataDirectory, '_map-order.json')
const sharedAiStateFiles = [aiAttributionsFile, aiConversationAttributionsFile, aiConversationOriginsFile,
  aiDelegationsFile, aiRequestReceiptsFile, groupDocumentInstructionsFile, cardMoveOperationsFile, cardConversationStartsFile,
  path.join(dataDirectory, '_ai-delegation-request-failures.json')]
const storageResources = createStorageResources()
function resourceForFile(file) {
  const relative = path.relative(dataDirectory, file).replaceAll('\\', '/')
  const document = /^([a-z0-9][a-z0-9-]{0,79})\.json$/.exec(relative)
    ?? /^_(?:comments|history|daily-backups|assets)\/([a-z0-9][a-z0-9-]{0,79})(?:\.json|\/|$)/.exec(relative)
  if (document) return `doc:${document[1]}`
  if (relative.startsWith('_notifications/')) return `notification:${path.basename(file, '.json')}`
  return `state:${relative}`
}
let scheduleRevision = 0
const scheduleChecks = new Map()
const invalidateStorageFile = (file) => {
  const key = resourceForFile(file)
  if (key.startsWith('doc:')) {
    documentReads.invalidate(key.slice(4))
    commentReads.invalidate(key.slice(4))
    scheduleRevision++
  } else if (['_document-lifecycle.json', '_users.json'].includes(path.basename(file))) scheduleRevision++
}
// 반영이 끝난 after-image는 다시 읽지 않으므로 백그라운드에서 압축 보관한다. 기동 직후 1분은 기다린다.
const storageJournal = createStorageJournal({ root: dataDirectory, resources: storageResources, keyForFile: resourceForFile,
  invalidate: (file) => invalidateStorageFile(file), compressAppliedImages: process.env.MNP_JOURNAL_IMAGE_COMPRESSION !== '0',
  imageCompactionStartDelayMs: Number(process.env.MNP_JOURNAL_IMAGE_COMPACTION_DELAY_MS ?? 60_000) })
const storageChanges = createStorageChanges({
  root: dataDirectory, resources: storageResources, keyForFile: resourceForFile,
  journal: storageJournal, invalidate: invalidateStorageFile,
})
const { readFile, writeFile, readdir, rm, stat, replaceFile: replaceFileWithRetry } = storageChanges
const requestBodies = new WeakMap()
const requestBinaryBodies = new WeakMap()
const withResources = (keys, operation) => storageResources.withResources(keys, operation)
const withDocument = (mapId, operation) => withResources([`doc:${mapId}`], () => storageChanges.run(operation))
const withAiResources = (ids, operation) => withResources([{ key: 'catalog', mode: 'read' }], () => withResources([
  ...ids.filter((id) => typeof id === 'string' && isValidMapId(id)).map((id) => `doc:${id}`),
  ...sharedAiStateFiles.map(resourceForFile),
], operation))
async function linkStoredConversation(mapId, cardId, conversationId, conversationLink, user, { makePrimary = false } = {}) {
  return withDocument(mapId, async () => {
    documentReconstruction.assertWritable(mapId)
    const current = await readMap(mapId)
    if (!current || current.trashedAt || !current.nodes.some((node) => node.id === cardId)) {
      throw storageResourceError('CARD_NOT_FOUND', '대화를 연결할 현재 카드를 찾을 수 없습니다.')
    }
    return saveMap(mapId, { nodes: current.nodes.map((node) => node.id === cardId
      ? { ...node, data: withAiConversationLink(node.data, conversationLink, { makePrimary }) } : node), edges: current.edges },
    user, current.title, current.color, 'content', { expectedVersion: current.version })
  })
}
function persistSharedState(file, snapshot) {
  const key = resourceForFile(file)
  return withResources([key], () => {
    if (storageChanges.current()) return writeStoredArray(file, snapshot())
    return storageChanges.run(() => writeStoredArray(file, snapshot()))
  })
}
function scheduleAttributionPersistence() {
  // 인증 도우미는 동기 API다. 요청에서 수명을 분리하고 최신 메모리 값을 잠금 안에서 저장한다.
  const schedule = () => { void trackStorageBackground(() => persistAiAttributions(), 'AI attribution persistence')
    .catch((error) => console.error('[AI attribution persistence]', error)) }
  if (!storageChanges.afterCommit(schedule)) schedule()
}
function trackStorageBackground(operation, label) {
  return runtimeLifecycle.track(() => detachedStorageBudget(() => storageResources.detached(() => storageChanges.detached(operation))), label)
}
const distDirectory = path.join(projectDirectory, 'dist')
const port = Number(process.env.MNP_API_PORT ?? 4176)
const host = process.env.MNP_API_HOST ?? '127.0.0.1'
const webPort = Number(process.env.MNP_WEB_PORT ?? 4175)
const configuredAionUiBaseUrl = String(process.env.MNP_AIONUI_URL ?? '').trim()
const configuredAionUiBaseUrls = configuredAionUiBaseUrl ? [configuredAionUiBaseUrl.replace(/\/+$/, '')] : []
const configuredAionUiWebBaseUrl = String(process.env.MNP_AIONUI_WEB_URL ?? '').trim()
const fallbackAionUiBaseUrls = ['http://127.0.0.1:1986', 'http://127.0.0.1:5830']
const aionUiDiscoveryFile = path.resolve(
  String(process.env.MNP_AIONUI_DISCOVERY_FILE ?? '').trim() || path.join(tmpdir(), 'aionui-backend.json'),
)
const aionUiSubscriptionUsageFile = path.resolve(
  String(process.env.MNP_AIONUI_USAGE_FILE ?? '').trim() || path.join(tmpdir(), 'aionui-subscription-usage.json'),
)
const aionUiSubscriptionUsageStaleAfterMs = Math.max(
  60_000,
  Number(process.env.MNP_AIONUI_USAGE_STALE_AFTER_MS) || 180_000,
)
const workspacePoolRegistryFile = path.resolve(
  String(process.env.MNP_WORKSPACE_POOL_REGISTRY ?? '').trim()
    || path.join(projectDirectory, 'workspaces.json'),
)
const imageAssetMaxBytes = Math.max(1_000_000, Number(process.env.MNP_IMAGE_MAX_BYTES) || 15_000_000)
let activeAionUiBaseUrl = configuredAionUiBaseUrls[0] ?? fallbackAionUiBaseUrls[0]
let doorayApiConfigPromise = null
// 이 PC에서만 설정하는 Dooray 요청 외부 모듈 연결 지점(설정 파일은 데이터 폴더에 두며 저장소에 포함하지 않는다).
const doorayTransport = createDoorayTransport({ settingsFile: path.join(dataDirectory, '_dooray-transport.json') })
const doorayTaskPreviewCache = new Map()
const doorayCommentAuthorCache = new Map()
const doorayTaskTitleCacheDurationMs = 5 * 60 * 1000
const doorayTaskTitleBatchLimit = 50
// Dooray API 주소(api.dooray.com)로는 조직의 웹 주소를 알 수 없어 설정으로 받는다.
// 설정이 잘못돼도 서버 기동까지 막지는 않고 기본값으로 되돌린다.
const doorayMentionWebHostname = (() => {
  try {
    return normalizeDoorayWebHostname(process.env.MNP_DOORAY_WEB_HOST ?? '')
  } catch {
    console.error('[dooray-mentions] MNP_DOORAY_WEB_HOST 값이 올바르지 않아 기본 주소를 사용합니다.')
    return normalizeDoorayWebHostname('')
  }
})()
const doorayMentionScans = new Map()
const doorayMentionStateWrites = new Map()
const doorayMentionProjectLimit = 100
const doorayMentionQuickRangeIds = new Set([
  'today',
  'one-day',
  'two-days',
  'three-days',
  'seven-days',
  'thirty-days',
])
const sessionDurationMs = 8 * 60 * 60 * 1000
const rememberedSessionDurationMs = 30 * 24 * 60 * 60 * 1000
const sessions = new Map()
const eventClients = new Map()
const eventHeartbeatIntervalMs = Math.max(100, Number(process.env.MNP_EVENT_HEARTBEAT_INTERVAL_MS) || 25_000)
const aiConversationRuntimeStates = new Map()
const aiConversationRuntimeRefreshes = new Map()
const aiConversationRuntimeRequests = new Map()
const aiConversationRuntimeSummaries = new Map()
const deletedAiDocumentIds = new Set()
const aiDelegations = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiRequestReceipts = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiDelegationRequestContexts = new WeakMap()
let aiDelegationRequestFailures
const aiDelegationActions = new Set()
let aiDelegationPollRunning = false
const groupDocumentInstructions = createAiDocumentRecordMap(deletedAiDocumentIds)
const cardConversationStartRecords = createAiDocumentRecordMap(deletedAiDocumentIds)
const groupDocumentInstructionActions = createGroupDocumentInstructionDispatchCoordinator()
let groupDocumentInstructionPollRunning = false
const aiDelegationWaitPolls = new Map()
const localWorkspacePoolManager = new WorkspacePoolManager({
  registryFile: workspacePoolRegistryFile,
  stateFile: workspacePoolStateFile,
  commitAuthorNameForLease: (lease) => aiWorkspaceCommitAuthorName({
    conversationId: lease?.conversationId,
    mapId: lease?.mapId,
    cardId: lease?.cardId,
  }),
})
const remoteWorkspacePool = new RemoteWorkspacePool({ local: localWorkspacePoolManager,
  stateFile: path.join(dataDirectory, '_remote-workspace-pools.json'),
  mainMachineId: () => machineRegistry.mainMachineId, callRunner: fetchAionUiOn })
const workspacePoolManager = remoteWorkspaceFacade(localWorkspacePoolManager, remoteWorkspacePool)
let aiConversationRuntimeLibraryRefresh = null
const aiConversationRuntimeSnapshotStates = new Map()
const aionCoreDispatchCapabilitiesCaches = new Map()
const aionCoreDispatchCapabilitiesRequests = new Map()
const aionCoreDispatchCapabilitiesCacheMs = Math.max(
  500,
  Number(process.env.MNP_AIONCORE_CAPABILITIES_CACHE_MS) || 3_000,
)
const aiConversationRuntimePollIntervalMs = Math.max(2_000, Number(process.env.MNP_AI_RUNTIME_POLL_INTERVAL_MS) || 4_000)
const aiConversationRuntimeFailureGraceMs = Math.max(
  aiConversationRuntimePollIntervalMs * 2,
  Number(process.env.MNP_AI_RUNTIME_FAILURE_GRACE_MS) || 10_000,
)
const aiDelegationPollIntervalMs = Math.max(100, Number(process.env.MNP_AI_DELEGATION_POLL_INTERVAL_MS) || 3_000)
const aiDelegationSlowPollLogMs = Math.max(0, Number(process.env.MNP_AI_DELEGATION_SLOW_POLL_LOG_MS ?? 10_000))
const allowLegacyGroupDelegationCreation = legacyGroupDelegationCreationAllowed(
  process.env.MNP_ALLOW_LEGACY_GROUP_DELEGATION_CREATION,
)
const mapColors = ['violet', 'indigo', 'blue', 'cyan', 'teal', 'green', 'amber', 'orange', 'red', 'pink']
const commentReactions = ['👍', '❤️', '🎉', '👀']
const serverStartedAt = new Date().toISOString()

function detectedPublicIpv4() {
  const virtualInterfacePattern = /(?:vethernet|wsl|docker|hyper-v|vmware|virtualbox|loopback|터널)/i
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses ?? [])
      .filter((address) => (address.family === 'IPv4' || address.family === 4)
        && !address.internal
        && !address.address.startsWith('169.254.'))
      .map((address) => ({ name, address: address.address })))
  candidates.sort((first, second) => Number(virtualInterfacePattern.test(first.name)) - Number(virtualInterfacePattern.test(second.name)))
  return candidates[0]?.address ?? '127.0.0.1'
}

function resolvePublicBaseUrl() {
  const configured = String(process.env.MNP_PUBLIC_URL ?? '').trim()
  if (configured) {
    try {
      const url = new URL(/^https?:\/\//i.test(configured) ? configured : `http://${configured}`)
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        url.search = ''
        url.hash = ''
        return url.toString().replace(/\/+$/, '')
      }
    } catch {
      console.warn('[Mind & Progress] MNP_PUBLIC_URL이 올바르지 않아 자동 감지 주소를 사용합니다.')
    }
  }
  return `http://${detectedPublicIpv4()}:${webPort}`
}

const publicBaseUrl = resolvePublicBaseUrl()

function resolveAionUiWebBaseUrl() {
  const candidate = configuredAionUiWebBaseUrl || (() => {
    const url = new URL(publicBaseUrl)
    url.port = '7777'
    return url.toString()
  })()

  try {
    const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `http://${candidate}`)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('UNSUPPORTED_PROTOCOL')
    url.pathname = '/'
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/+$/, '')
  } catch {
    console.warn('[Mind & Progress] MNP_AIONUI_WEB_URL이 올바르지 않아 공개 주소의 7777 포트를 사용합니다.')
    const fallback = new URL(publicBaseUrl)
    fallback.port = '7777'
    fallback.pathname = '/'
    fallback.search = ''
    fallback.hash = ''
    return fallback.toString().replace(/\/+$/, '')
  }
}

const aionUiWebBaseUrl = resolveAionUiWebBaseUrl()

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64)
}

function temporaryPassword() {
  return `${randomBytes(8).toString('base64url')}!A7`
}

const bootstrapAdminEmail = String(process.env.MNP_ADMIN_EMAIL ?? 'admin@mind.local').trim().toLowerCase()
const configuredAdminPassword = String(process.env.MNP_ADMIN_PASSWORD ?? '')
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bootstrapAdminEmail)) {
  throw new Error('MNP_ADMIN_EMAIL must be a valid email address.')
}
if (configuredAdminPassword && configuredAdminPassword.length < 8) {
  throw new Error('MNP_ADMIN_PASSWORD must be at least 8 characters.')
}

const generatedAdminPassword = configuredAdminPassword ? null : temporaryPassword()
const bootstrapAdminPassword = configuredAdminPassword || generatedAdminPassword
const bootstrapAdminSalt = randomBytes(16).toString('hex')
const seedAdmin = {
  id: 'user-admin',
  name: '시스템 관리자',
  email: bootstrapAdminEmail,
  role: 'admin',
  active: true,
  createdAt: serverStartedAt,
  updatedAt: serverStartedAt,
  lastLoginAt: null,
  salt: bootstrapAdminSalt,
  passwordHash: hashPassword(bootstrapAdminPassword, bootstrapAdminSalt),
}
const seedPublicViewer = {
  id: 'user-public-viewer',
  name: '공개 뷰어',
  email: 'public-viewer@mind.invalid',
  role: 'viewer',
  active: true,
  systemManaged: true,
  createdAt: serverStartedAt,
  updatedAt: serverStartedAt,
  lastLoginAt: null,
  salt: randomBytes(16).toString('hex'),
  passwordHash: randomBytes(64),
}
const seedUsers = [seedAdmin, seedPublicViewer]
let users = seedUsers
const systemUser = { id: 'system', name: 'Mind & Progress', email: 'system@mind.local', role: 'viewer' }
const integrationUser = {
  id: 'system-aionui-ai',
  name: 'AI(모델 미지정)',
  email: 'aionui-ai@mind.invalid',
  role: 'editor',
  active: true,
}
let integrationToken = ''
const aiAttributionDurationMs = Math.max(50, Number(process.env.MNP_AI_ATTRIBUTION_DURATION_MS) || 8 * 60 * 60 * 1000)
const aiAttributions = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiConversationAttributions = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiConversationOrigins = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiConversationLaunches = createAiDocumentRecordMap(deletedAiDocumentIds)
const aiLaunchTracking = createAionUiLaunchTracking()
const aiWorkspaceHistories = new Map()
const distributedWorkSettings = new Map()
let machineRegistry = normalizeMachineRegistry([])
const machineOperationLongPollMs = Math.max(
  1_000,
  Math.min(120_000, Number(process.env.MNP_MACHINE_LONG_POLL_MS) || 25_000),
)
const machineOperationQueue = new MachineOperationQueue({
  dispatchTimeoutMs: Math.max(5_000, Number(process.env.MNP_MACHINE_DISPATCH_TIMEOUT_MS) || 30_000),
  resultTimeoutMs: Math.max(10_000, Number(process.env.MNP_MACHINE_RESULT_TIMEOUT_MS) || 180_000),
  createOperationId: () => randomBytes(12).toString('base64url'),
})
runtimeLifecycle.signal.addEventListener('abort', () => {
  const interrupted = machineOperationQueue.shutdown()
  if (interrupted.length) console.warn('[Runtime] machine operation waits interrupted', JSON.stringify(interrupted))
}, { once: true })
const machinePairingStore = new MachinePairingStore()
const runnerCallbackBaseUrls = new Map()
const runnerObservedAddresses = new Map()
const aiAttributionContinuationToken = Symbol('aiAttributionContinuationToken')

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, publicAccess: user.systemManaged === true }
}

function accountUser(user) {
  return {
    ...publicUser(user),
    mainMachineAllowed: mainMachineAllowed(user),
    active: user.active !== false,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
  }
}

/**
 * Resolves the MnP account name of the human who started the AI conversation, for checkpoint commit prefixes.
 * Order: conversation origin → persistent conversation attribution → card conversation link
 * → delegations targeting the conversation → the requesting user. Unknown or system ids fall through.
 */
async function aiWorkspaceCommitAuthorName({ conversationId = '', mapId = '', cardId = '', user = null } = {}) {
  const normalizedConversationId = String(conversationId ?? '').trim()
  const origin = normalizedConversationId ? aiConversationOrigins.get(normalizedConversationId) : null
  const scopeMapId = String(origin?.mapId ?? mapId ?? '').trim()
  const scopeCardId = String(origin?.cardId ?? cardId ?? '').trim()
  const candidates = [{ source: 'origin', id: origin?.startedBy }]
  if (normalizedConversationId && scopeMapId && scopeCardId) {
    const attribution = aiConversationAttributions.get(conversationAttributionKey(scopeMapId, scopeCardId))
    if (attribution?.conversationId === normalizedConversationId) {
      candidates.push({ source: 'attribution', id: attribution.startedBy })
    }
    let map = null
    try {
      map = isValidMapId(scopeMapId) ? await readMap(scopeMapId) : null
    } catch (error) {
      console.warn('[AI workspace commit author]', error)
    }
    const card = map?.nodes?.find((node) => node.id === scopeCardId)
    const link = aiConversationLinksFromData(card?.data).find((item) => item.conversationId === normalizedConversationId)
    candidates.push({ source: 'conversation-link', id: link?.startedBy?.id })
  }
  if (normalizedConversationId) {
    const delegations = [...aiDelegations.values()]
      .filter((delegation) => delegation.targetConversationId === normalizedConversationId)
      .sort((first, second) => String(second.updatedAt ?? second.createdAt ?? '')
        .localeCompare(String(first.updatedAt ?? first.createdAt ?? '')))
    for (const delegation of delegations) candidates.push({ source: 'delegation', id: delegation.startedBy })
  }
  candidates.push({ source: 'request-user', id: user?.id })
  return resolveCommitAuthorAccount({ candidates, users })?.name ?? null
}

function canEdit(user) {
  return user?.role === 'editor' || user?.role === 'admin'
}

function isPublicViewer(user) {
  return user?.systemManaged === true
}

function sendJson(response, statusCode, body, headers = {}) {
  if (storageChanges.deferResponse(statusCode, (stored) => sendJson(response, stored?.status ?? statusCode, stored?.body ?? body, headers), body, headers)) return
  storagePhase.publish({ name: 'before-response', requestId: body?.requestId, transactionId: body?.transactionId })
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...headers,
  })
  response.end(JSON.stringify(body))
  storagePhase.publish({ name: 'after-response', requestId: body?.requestId, transactionId: body?.transactionId })
}

function sendSharedKnowledgeMaintenanceError(response, error) {
  if (!(error instanceof SharedKnowledgeMaintenanceError)) return false
  sendJson(response, error.status, {
    error: error.message,
    code: error.code,
    ...error.details,
    ...(error.status === 409 ? { reasonCode: error.code === 'SHARED_KNOWLEDGE_REVIEW_HASH_MISMATCH' ? 'FIELD_CONFLICT' : 'READ_DEPENDENCY_CHANGED',
      outcome: 'not-applied', retryable: false, conflicts: [{ resource: 'sharedKnowledge', cardId: error.details?.cardId,
        field: 'sharedKnowledge', kind: error.code === 'SHARED_KNOWLEDGE_REVIEW_HASH_MISMATCH' ? 'FIELD_CONFLICT' : 'READ_DEPENDENCY_CHANGED',
        expected: error.details?.expectedSha256 ?? null,
        current: error.details?.currentSha256 ?? null }] } : {}),
  })
  return true
}

async function reviewDependencies(map, cardId, comments) {
  const related = new Set([cardId, ...map.edges.filter((e) => e.source === cardId || e.target === cardId).flatMap((e) => [e.source, e.target])])
  const sources = []
  for (const node of map.nodes.filter((n) => related.has(n.id) && n.data?.reference)) {
    const reference = node.data.reference
    const source = await readMapProjection(reference.mapId, {}, ({ map }) => ({ ...mapFields(map), nodes: map.nodes.filter((node) => node.id === reference.nodeId) }))
    const sourceCard = source?.nodes.find((n) => n.id === reference.nodeId)
    sources.push({ localCardId: node.id, reference, lifecycleVersion: source?.lifecycleVersion ?? 0,
      unavailable: !source || Boolean(source.trashedAt || source.archivedAt),
      card: sourceCard ? { id: sourceCard.id, type: sourceCard.type, data: sourceCard.data } : null,
      comments: sourceCard ? await listComments(reference.mapId, reference.nodeId) : [] })
  }
  return { token: reviewContextToken(map, cardId, comments, sources), sources }
}

function requestClientId(request) {
  return String(request.headers['x-mnp-client'] ?? '').slice(0, 120) || null
}

function removeEventClient(client) {
  const clientInfo = eventClients.get(client)
  if (!eventClients.delete(client) || !clientInfo?.mapId) return
  queueMicrotask(() => broadcastPresence(clientInfo.mapId))
}

function broadcastEvent(payload, predicate = () => true) {
  if (storageChanges.effect('sse', payload.mapId ?? payload.type, { payload })) return 0
  if (storageChanges.current()?.effectKind !== 'sse' && storageChanges.afterCommit(() => broadcastEvent(payload, predicate))) return 0
  const eventId = payload.eventId ?? storageChanges.current()?.effectId
  const message = `${eventId ? `id: ${eventId}\n` : ''}data: ${JSON.stringify({ ...payload, ...(eventId ? { eventId } : {}) })}\n\n`
  let deliveredClientCount = 0
  for (const [client, clientInfo] of eventClients) {
    if (!predicate(clientInfo)) continue
    if (client.destroyed || client.writableEnded) {
      removeEventClient(client)
      continue
    }
    try {
      client.write(message)
      deliveredClientCount += 1
    } catch {
      removeEventClient(client)
    }
  }
  return deliveredClientCount
}

function broadcastNotification(notification) {
  broadcastEvent({ type: 'notification', notification: notificationPublicView(notification) }, (client) => client.user.id === notification.userId)
}

function broadcastAiDelegationChange(delegation) {
  broadcastEvent({ type: 'ai-delegation-changed', delegation: {
    ...delegationPublicView(delegation), notificationStatus: aiDelegationNotificationStatus(delegation),
  } })
}

function broadcastPresence(mapId) {
  if (!mapId) return
  const clientsById = new Map()
  for (const client of eventClients.values()) {
    if (client.mapId === mapId) clientsById.set(client.clientId, { clientId: client.clientId, user: client.user })
  }
  broadcastEvent({ type: 'presence', mapId, clients: [...clientsById.values()] })
}

function broadcastMapChange(request, mapId, action, user) {
  broadcastEvent({
    type: 'map-changed',
    mapId,
    action,
    sourceClientId: requestClientId(request),
    updatedAt: new Date().toISOString(),
    updatedBy: publicUser(user),
  })
}

function parseCookies(request) {
  const cookies = new Map()
  for (const item of (request.headers.cookie ?? '').split(';')) {
    const separator = item.indexOf('=')
    if (separator < 0) continue
    cookies.set(item.slice(0, separator).trim(), decodeURIComponent(item.slice(separator + 1).trim()))
  }
  return cookies
}

function sessionTokenKey(token) {
  return createHash('sha256').update(token).digest('hex')
}

function integrationRequestScope(request) {
  return {
    mapId: String(request.headers['x-mnp-ai-map-id'] ?? '').trim().slice(0, 120),
    cardId: String(request.headers['x-mnp-ai-card-id'] ?? '').trim().slice(0, 120),
    editorId: String(request.headers['x-mnp-ai-editor-id'] ?? '').trim().slice(0, 120),
    conversationId: String(request.headers['x-mnp-ai-conversation-id'] ?? '').trim().slice(0, 120),
  }
}

function conversationAttributionKey(mapId, cardId) {
  return `${mapId}:${cardId}`
}

function validAiConversationId(value) {
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(String(value ?? ''))
}

function normalizeAiConversationOrigin(value) {
  const conversationId = String(value?.conversationId ?? '').trim()
  const mapId = String(value?.mapId ?? '').trim()
  const cardId = String(value?.cardId ?? '').trim()
  if (!validAiConversationId(conversationId) || !isValidMapId(mapId) || !cardId || cardId.length > 120) return null
  const workspace = String(value?.workspace ?? '').trim().slice(0, 4_096) || null
  const workspacePoolId = String(value?.workspacePoolId ?? '').trim().slice(0, 120) || null
  const homeMachineId = normalizeMachineId(value?.homeMachineId)
    || machineRegistry.mainMachineId
    || mainMachineDescriptor().machineId
  return {
    conversationId,
    homeMachineId,
    mapId,
    cardId,
    startedBy: String(value?.startedBy ?? '').trim().slice(0, 120) || null,
    linkedAt: normalizedIsoDate(value?.linkedAt),
    ...(workspace ? { workspace } : {}),
    ...(workspacePoolId ? { workspacePoolId } : {}),
  }
}

function rememberAiConversationOrigin(value, { assignCard = false } = {}) {
  const origin = normalizeAiConversationOrigin(value)
  if (!origin) return null
  const existing = aiConversationOrigins.get(origin.conversationId)
  if (existing) {
    const enriched = {
      ...existing,
      ...(assignCard ? { mapId: origin.mapId, cardId: origin.cardId } : {}),
      homeMachineId: existing.homeMachineId || origin.homeMachineId,
      startedBy: existing.startedBy || origin.startedBy,
      ...(origin.workspace ? { workspace: origin.workspace } : {}),
      ...(origin.workspacePoolId ? { workspacePoolId: origin.workspacePoolId } : {}),
    }
    aiConversationOrigins.set(origin.conversationId, enriched)
    return enriched
  }
  aiConversationOrigins.set(origin.conversationId, origin)
  return origin
}

async function formatAiCardConversationTitle(map, card) {
  const isDocumentRoot = documentRoot(map)?.id === card.id && !card.data?.reference
  const project = isDocumentRoot ? await groupProjects.forDocument(map.id) : null
  return formatAiConversationTitle(map.title, card.data?.label ?? card.id, {
    isDocumentRoot,
    purpose: project?.role === 'coordinator' ? 'group-coordination' : 'card',
  })
}

async function resolveAiConversationNavigation(conversationId) {
  const normalizedConversationId = String(conversationId ?? '').trim()
  const origin = aiConversationOrigins.get(normalizedConversationId)
  if (!origin) return null
  const map = await readMap(origin.mapId)
  if (!map || map.trashedAt) return null
  const card = map.nodes.find((node) => node.id === origin.cardId)
  if (!card || !isAiConversationLinked(card.data, normalizedConversationId)) return null
  const groupProject = await groupProjects.forDocument(map.id)
  const isDocumentRoot = documentRoot(map)?.id === card.id && !card.data?.reference
  const coordinatorGroup = groupProject?.role === 'coordinator' && isDocumentRoot
    ? { id: groupProject.groupId, title: groupProject.name, role: 'coordinator' }
    : null
  const conversationLink = aiConversationLinksFromData(card.data)
    .find((link) => link.conversationId === normalizedConversationId)
  const owners = ownersOfConversation(normalizedConversationId, conversationLink)
  const recordedStartedBy = owners.length === 1 ? owners[0] : null
  const configuredPrimaryConversationId = primaryAiConversationIdFromData(card.data)
  const primaryConversationId = isAiConversationLinked(card.data, configuredPrimaryConversationId)
    ? configuredPrimaryConversationId : null
  return {
    target: {
      mapId: map.id,
      documentTitle: map.title,
      cardId: card.id,
      cardTitle: String(card.data?.label ?? '').trim() || '제목 없는 카드',
      archived: Boolean(map.archivedAt),
      titlePrefix: aiConversationTitlePrefix({ isDocumentRoot, purpose: coordinatorGroup ? 'group-coordination' : 'card' }),
      cardRole: coordinatorGroup ? 'group-coordinator' : isDocumentRoot ? 'document-root' : 'card',
      conversationRole: normalizedConversationId === primaryConversationId ? 'primary' : 'auxiliary',
      primaryConversationId,
      ...(coordinatorGroup ? { group: coordinatorGroup } : {}),
    },
    recordedStartedBy,
  }
}

function localEventClientCount() {
  return [...eventClients.values()].filter((client) => client.localLoopback).length
}

function aiConversationSelectionDeviceKey(address) {
  const normalizedAddress = normalizeSelectionDeviceAddress(address)
  return normalizedAddress
    ? createHash('sha256').update(`mindnprogress-ai-selection-device:${normalizedAddress}`).digest('base64url')
    : null
}

function aiConversationSelectionIdentity(request, recordedStartedBy = null) {
  const claimedEditorId = integrationRequestScope(request).editorId
  const editorId = recordedStartedBy || claimedEditorId || null
  const account = editorId
    ? users.find((candidate) => candidate.id === editorId && candidate.active !== false && canEdit(candidate)) ?? null
    : null
  const forwardedAddressValue = String(request.headers['x-mnp-selection-device-address'] ?? '').trim()
  const deviceAddress = forwardedAddressValue
    ? normalizeClientAddress(forwardedAddressValue)
    : requestClientAddress(request)
  return {
    editorId,
    account,
    accountMismatch: Boolean(recordedStartedBy && claimedEditorId && recordedStartedBy !== claimedEditorId),
    deviceKey: aiConversationSelectionDeviceKey(deviceAddress),
    invalidForwardedAddress: Boolean(forwardedAddressValue && !deviceAddress),
  }
}

function matchingAiConversationSelectionClientCount(identity) {
  if (!identity.account || !identity.deviceKey) return 0
  return [...eventClients.values()].filter((client) => (
    client.user.id === identity.account.id && client.selectionDeviceKey === identity.deviceKey
  )).length
}

function conversationHomeMachineId(conversationId, fallbackLink = null) {
  return normalizeMachineId(aiConversationOrigins.get(String(conversationId ?? ''))?.homeMachineId)
    || normalizeMachineId(fallbackLink?.homeMachineId)
    || machineRegistry.mainMachineId
}

function resolveTargetMachineForUser(user, requestedMachineId = '') {
  const requested = String(requestedMachineId ?? '').trim()
  const normalizedRequested = normalizeMachineId(requested)
  if (requested && !normalizedRequested) {
    throw new SubMachinePayloadError('실행 머신 ID가 올바르지 않습니다.')
  }
  const targets = distributedWorkTargets(
    machineRegistry,
    distributedWorkSettings.get(user.id),
    machineViewer(user),
  )
  const machineId = normalizedRequested || targets.defaultMachineId
  const machine = targets.machines.find((candidate) => candidate.machineId === machineId)
  if (!machine) throw new SubMachinePayloadError('선택한 실행 머신을 사용할 수 없습니다.')
  return { machineId, machine, targets }
}

// 위임·그룹 지시가 새 대화를 만들 머신을 정한다. 우선순위는 chooseNewConversationMachine(명시 > 기존 담당 머신 >
// 요청한 AI 대화의 서브 머신 > 편집자 기본 머신)를 따르고, 고른 머신을 쓸 수 없으면 다른 머신으로 바꾸지 않고 거부한다.
function resolveNewConversationMachine(user, { requestedMachineId = '', preferredMachineId = '', requesterMachineId = '' } = {}) {
  const choice = chooseNewConversationMachine({ requestedMachineId, preferredMachineId, requesterMachineId, mainMachineId: machineRegistry.mainMachineId })
  try {
    return { ...resolveTargetMachineForUser(user, choice.machineId), machineSource: choice.machineSource }
  } catch (error) {
    if (choice.machineSource !== 'requester-machine' || !(error instanceof SubMachinePayloadError)) throw error
    throw new SubMachinePayloadError(`현재 AI 대화가 실행 중인 ${machineLabel(choice.machineId)}에 새 대화를 만들 수 없습니다. 분산 작업 설정과 머신 연결을 확인하거나 machineId로 실행할 머신을 지정하세요.`)
  }
}

// 담당 머신 이동 전 확인: 같은 카드에 끝나지 않은 위임이 있거나 이전 담당이 실행 중이면 옮기지 않는다.
// 이전 담당의 상태를 확인하지 못하면 두 대화가 동시에 일할 수 있으므로 옮기지 않는다(삭제된 대화는 허용).
async function primaryMachineChangeBlocker({ mapId, targetCard, machineChange }) {
  const active = [...aiDelegations.values()].find((item) => item.mapId === mapId && item.targetCardId === targetCard.id && !aiDelegationIsTerminal(item))
  if (active) return { status: 409, reasonCode: 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_BLOCKED',
    message: '이 카드에 아직 끝나지 않은 위임이 있어 담당 머신을 옮기지 않았습니다. 기존 위임을 먼저 마무리하세요.',
    payload: { delegation: delegationPublicView(active) } }
  const link = aiConversationLinksFromData(targetCard.data).find((item) => item.conversationId === machineChange.previousConversationId)
  try {
    const conversation = await fetchAiConversationRuntime(machineChange.previousConversationId, link)
    const runtime = normalizeAiConversationRuntime(machineChange.previousConversationId, conversation)
    if (runtime.state !== 'idle') return { status: 409, reasonCode: 'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_BLOCKED',
      message: `이전 담당 대화가 ${runtime.state} 상태라 담당 머신을 옮기지 않았습니다. 이전 담당이 멈춘 뒤 다시 요청하세요.`, payload: { runtime } }
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (error.status === 404) return null
    return { status: 503, reasonCode: 'AI_DELEGATION_PRIMARY_LOOKUP_UNAVAILABLE',
      message: '이전 담당 대화의 상태를 확인하지 못해 담당 머신을 옮기지 않았습니다.' }
  }
  return null
}

function machineLabel(machineId) {
  return findMachine(machineRegistry, machineId)?.label ?? machineId
}

function machineAccessibleByUser(user, machineId) {
  const account = users.find((item) => item.id === user?.id)
  if (!account || account.active === false || !canEdit(account)) return false
  const machine = findMachine(machineRegistry, machineId)
  return Boolean(machine && machineTargetableBy(machineRegistry, machine, machineViewer(user)))
}

function ownersOfConversation(conversationId, link) {
  return conversationOwners(conversationId, { origins: aiConversationOrigins,
    attributions: aiConversationAttributions.values(), transient: aiAttributions.values(), link })
}

function conversationAccessibleByUser(user, conversationId, link) {
  user = users.find((item) => item.id === user?.id) ?? user
  return conversationOwnedBy(user, ownersOfConversation(conversationId, link))
    && machineAccessibleByUser(user, conversationHomeMachineId(conversationId, link))
}

function assertConversationOwner(user, conversationId, link) {
  if (!conversationAccessibleByUser(user, conversationId, link)) {
    throw Object.assign(conversationConnectionError('대화 시작자와 실행 머신 권한을 확인할 수 없습니다.', 403, 'AI_CONVERSATION_OWNER_DENIED'), { reasonCode: 'AI_CONVERSATION_OWNER_DENIED' })
  }
}

// 일반 문서 저장으로 전용 대화 API의 소유권 검사를 우회하지 못하게 한다.
function assertConversationContentAccess(user, before, after) {
  const previous = new Map((before?.nodes ?? []).map((node) => [node.id, node]))
  for (const node of after?.nodes ?? []) {
    if (node.data?.reference) continue
    const oldData = previous.get(node.id)?.data
    const oldLinks = new Map(aiConversationLinksFromData(oldData).map((link) => [link.conversationId, link]))
    for (const link of aiConversationLinksFromData(node.data)) {
      const old = oldLinks.get(link.conversationId)
      if (JSON.stringify(old) !== JSON.stringify(link)) assertConversationOwner(user, link.conversationId, old)
    }
    const primary = primaryAiConversationIdFromData(node.data)
    if (primary && primary !== primaryAiConversationIdFromData(oldData)) {
      assertConversationOwner(user, primary, oldLinks.get(primary))
    }
  }
}

function integrationIdentityAllowed(request) {
  const scope = integrationRequestScope(request)
  const attribution = aiAttributions.get(sessionTokenKey(String(request.headers['x-mnp-ai-attribution'] ?? '')))
  return integrationIdentityMatches({ ...scope, attribution, owners: ownersOfConversation(scope.conversationId || attribution?.conversationId) })
}

function aionUiWebBaseUrlForMachine(machineId) {
  if (!machineId || machineId === machineRegistry.mainMachineId) return aionUiWebBaseUrl
  const observedAddress = runnerObservedAddresses.get(normalizeMachineId(machineId))
  if (!observedAddress) {
    throw new SubMachinePayloadError('서브 머신의 AionUi WebUI 접속 주소를 확인할 수 없습니다. Runner 연결을 확인한 뒤 다시 시도해 주세요.')
  }
  const url = new URL(aionUiWebBaseUrl)
  url.hostname = observedAddress.includes(':') ? `[${observedAddress}]` : observedAddress
  return url.toString().replace(/\/+$/, '')
}

function isLoopbackClientAddress(value) {
  return value === '::1' || value.startsWith('127.')
}

function noteRunnerObservedAddress(machineId, request) {
  const normalizedMachineId = normalizeMachineId(machineId)
  if (!normalizedMachineId) return null

  // 직접 접속이면 소켓 주소를 사용해 Runner가 임의로 넣은 전달 헤더를 신뢰하지 않는다.
  // 로컬 Vite 프록시를 경유한 경우에만 프록시가 마지막에 붙인 실제 접속 주소를 사용한다.
  const directAddress = normalizeClientAddress(request?.socket?.remoteAddress)
  const observedAddress = directAddress && !isLoopbackClientAddress(directAddress)
    ? directAddress
    : requestClientAddress(request)
  if (!observedAddress || isLoopbackClientAddress(observedAddress)) return null
  runnerObservedAddresses.set(normalizedMachineId, observedAddress)
  return observedAddress
}

function normalizeRunnerCallbackBaseUrl(value) {
  try {
    const url = new URL(String(value ?? '').trim())
    const loopback = url.hostname === '127.0.0.1' || url.hostname === '[::1]'
    const port = Number(url.port)
    if (url.protocol !== 'http:' || !loopback || !Number.isInteger(port) || port < 1 || port > 65_535
      || url.username || url.password || (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return null
    return url.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}

function noteRunnerCallbackBaseUrl(machineId, value) {
  const normalizedMachineId = normalizeMachineId(machineId)
  const baseUrl = normalizeRunnerCallbackBaseUrl(value)
  if (!normalizedMachineId || !baseUrl) {
    if (normalizedMachineId) runnerCallbackBaseUrls.delete(normalizedMachineId)
    return null
  }
  runnerCallbackBaseUrls.set(normalizedMachineId, baseUrl)
  return baseUrl
}

function runnerCallbackBaseUrlForMachine(machineId) {
  return runnerCallbackBaseUrls.get(normalizeMachineId(machineId)) ?? null
}

function clearRunnerRuntimeRouting(machineId) {
  const normalizedMachineId = normalizeMachineId(machineId)
  if (!normalizedMachineId) return
  runnerCallbackBaseUrls.delete(normalizedMachineId)
  runnerObservedAddresses.delete(normalizedMachineId)
}

function scopedAttribution(request) {
  return resolveScopedAttribution(integrationRequestScope(request), [...aiAttributions.values()], aiConversationAttributions)
}

function attributionUser(attribution) {
  const startedBy = conversationStarterId(attribution.startedBy) || ownersOfConversation(attribution.conversationId)[0]
  const editor = users.find((candidate) => candidate.id === startedBy
    && candidate.active !== false && canEdit(candidate))
  return editor
    ? { ...editor, name: attribution.authorName }
    : { ...integrationUser, name: attribution.authorName }
}

function requestDeclaredAiAuthorName(request) {
  const cleanIdentityPart = (value, maxLength) => [...String(value ?? '')]
    .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
    .join('').trim().slice(0, maxLength)
  const aiType = cleanIdentityPart(request.headers['x-mnp-ai-type'], 120)
  const aiModel = cleanIdentityPart(request.headers['x-mnp-ai-model'], 160)
  return aiType && aiModel ? `${aiType}(${aiModel})` : ''
}

function traceAttribution(request, source, user, scope, attributionToken = '') {
  if (request.method === 'GET' && source === 'token') return
  let pathname = String(request.url ?? '')
  try { pathname = new URL(pathname, 'http://mindnprogress.local').pathname } catch { /* 원문 경로를 사용합니다. */ }
  console.log('[AI attribution]', JSON.stringify({
    source,
    method: request.method,
    path: pathname,
    mapId: scope.mapId || null,
    cardId: scope.cardId || null,
    editorId: scope.editorId || null,
    conversationId: scope.conversationId || null,
    actorId: user?.id ?? null,
    authorName: user?.name ?? null,
    tokenHashPrefix: attributionToken ? sessionTokenKey(attributionToken).slice(0, 12) : null,
    continuationIssued: Boolean(request[aiAttributionContinuationToken]),
  }))
}

function canContinueScopedAttribution(attribution, scope, match) {
  // 카드에 잠시 발급된 귀속만으로는 현재 호출자와 같은 AI인지 알 수 없다.
  // 요청이 밝힌 conversationId로 찾은 귀속, 영속 대화 귀속이거나
  // 동일 conversationId로 검증된 카드 귀속만 세션으로 이어간다.
  if (match === 'conversation-id' || match === 'conversation') return true
  if (match !== 'card' || !attribution.conversationId) return false
  const conversation = aiConversationAttributions.get(conversationAttributionKey(scope.mapId, scope.cardId))
  return Boolean(conversation
    && conversation.conversationId === attribution.conversationId
    && conversation.authorName === attribution.authorName
    && conversation.startedBy === attribution.startedBy)
}

function issueAttributionContinuation(request, attribution, scope, match) {
  if (String(request.headers['x-mnp-ai-request-attribution-continuation'] ?? '').trim().toLowerCase() !== 'true') return
  if (!attribution?.authorName || !scope.mapId || !scope.cardId) return
  if (!canContinueScopedAttribution(attribution, scope, match)) return

  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  aiAttributions.set(sessionTokenKey(token), {
    authorName: attribution.authorName,
    agentId: attribution.agentId ?? null,
    agentName: attribution.agentName ?? null,
    modelId: attribution.modelId ?? null,
    modelName: attribution.modelName ?? null,
    providerId: attribution.providerId ?? null,
    mapId: scope.mapId,
    cardId: scope.cardId,
    startedBy: attribution.startedBy ?? null,
    createdAt: now,
    expiresAt: now + aiAttributionDurationMs,
    ...(attribution.conversationId ? { conversationId: attribution.conversationId } : {}),
  })
  request[aiAttributionContinuationToken] = token
  scheduleAttributionPersistence()
}

function attributedIntegrationUser(request) {
  if (!integrationIdentityAllowed(request)) return null
  const editorId = String(request.headers['x-mnp-ai-editor-id'] ?? '').trim()
    || ownersOfConversation(integrationRequestScope(request).conversationId)[0] || ''
  const editor = editorId
    ? users.find((candidate) => candidate.id === editorId && candidate.active !== false && canEdit(candidate))
    : null
  const attributionToken = String(request.headers['x-mnp-ai-attribution'] ?? '').trim()
  if (!attributionToken) {
    const declaredAuthorName = requestDeclaredAiAuthorName(request)
    const resolved = resolveAttributionWithoutToken(
      integrationRequestScope(request),
      declaredAuthorName,
      [...aiAttributions.values()],
      aiConversationAttributions,
    )
    if (resolved.authorName) {
      const user = { ...(editor ?? integrationUser), name: resolved.authorName }
      traceAttribution(request, 'self-declared', user, resolved.scope)
      return user
    }
    if (resolved.attribution) {
      const user = attributionUser(resolved.attribution)
      issueAttributionContinuation(request, resolved.attribution, resolved.scope, resolved.match)
      traceAttribution(request, `${resolved.match}-scope-fallback`, user, resolved.scope)
      return user
    }
    const user = editor ? { ...editor, name: `${editor.name}의 AI` } : integrationUser
    traceAttribution(request, editor ? 'editor-fallback' : 'model-unspecified', user, resolved.scope)
    return user
  }
  const scoped = scopedAttribution(request)
  const tokenKey = sessionTokenKey(attributionToken)
  const attribution = aiAttributions.get(tokenKey)
  if (!attribution) {
    if (scoped.attribution) {
      const user = attributionUser(scoped.attribution)
      issueAttributionContinuation(request, scoped.attribution, scoped.scope, scoped.match)
      traceAttribution(request, `unknown-token-${scoped.match}-scope-fallback`, user, scoped.scope, attributionToken)
      return user
    }
    const user = editor ? { ...editor, name: `${editor.name}의 AI` } : null
    traceAttribution(request, editor ? 'unknown-token-editor-fallback' : 'unknown-token', user, scoped.scope, attributionToken)
    return user
  }
  if (attribution.expiresAt <= Date.now()) {
    aiAttributions.delete(tokenKey)
    scheduleAttributionPersistence()
    if (scoped.attribution) {
      const user = attributionUser(scoped.attribution)
      issueAttributionContinuation(request, scoped.attribution, scoped.scope, scoped.match)
      traceAttribution(request, `expired-token-${scoped.match}-scope-fallback`, user, scoped.scope, attributionToken)
      return user
    }
    const user = editor ? { ...editor, name: `${editor.name}의 AI` } : null
    traceAttribution(request, editor ? 'expired-token-editor-fallback' : 'expired-token', user, scoped.scope, attributionToken)
    return user
  }
  const user = attributionUser(attribution)
  traceAttribution(request, 'token', user, scoped.scope, attributionToken)
  return user
}

function hasValidIntegrationBearer(request) {
  const authorization = String(request.headers.authorization ?? '')
  const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!bearerToken || !integrationToken) return false
  const candidate = Buffer.from(bearerToken)
  const expected = Buffer.from(integrationToken)
  return candidate.length === expected.length && timingSafeEqual(candidate, expected)
}

function getSignedInUser(request) {
  const token = parseCookies(request).get('mnp_session')
  if (!token) return null
  const tokenKey = sessionTokenKey(token)
  const session = sessions.get(tokenKey)
  if (!session) return null
  if (session.expiresAt <= Date.now()) {
    sessions.delete(tokenKey)
    if (session.persistent) void trackStorageBackground(() => persistSessions(), 'Session cleanup').catch((error) => console.error('[Session cleanup]', error))
    return null
  }
  return users.find((user) => user.id === session.userId && user.active !== false) ?? null
}

// 연동 토큰으로 인증한 요청의 사용자는 X-MNP-AI-Editor-Id 헤더로 고른 편집자 권한을 쓰지만,
// 관리자 기능(계정 관리·타인 머신 관리)은 로그인 세션으로만 연다. 토큰을 가진 프로세스가
// 헤더 하나로 관리자가 되지 않도록 연동 경로에서 만든 사용자 객체를 따로 표시한다.
const integrationActors = new WeakSet()

function isIntegrationActor(user) {
  return Boolean(user) && integrationActors.has(user)
}

function getCurrentUser(request) {
  if (hasValidIntegrationBearer(request)) {
    const user = attributedIntegrationUser(request)
    if (!user) return user
    // 사본에 표시해 users 배열의 원본 객체(쿠키 세션이 쓰는 객체)에는 영향을 주지 않는다.
    const actor = { ...user }
    integrationActors.add(actor)
    return actor
  }
  return getSignedInUser(request)
}

async function readJsonBody(request) {
  if (!requestBodies.has(request)) requestBodies.set(request, runtimeLifecycle.readJsonBody(request))
  return requestBodies.get(request)
}

function getDoorayApiConfig() {
  // Dooray 요청은 연결 지점을 거친다. 데이터 폴더 설정이 없으면 원래 fetch와 같다(docs/dooray-transport.md).
  doorayApiConfigPromise ??= loadDoorayApiConfig().then((config) => ({ ...config, fetch: doorayTransport }))
  return doorayApiConfigPromise
}

async function resolveDoorayTaskPreview(parsed, config) {
  const cached = doorayTaskPreviewCache.get(parsed.key)
  if (cached && cached.expiresAt > Date.now()) return cached.task

  const task = await fetchDoorayTaskPreview(parsed, config)
  doorayTaskPreviewCache.set(parsed.key, {
    task,
    expiresAt: Date.now() + doorayTaskTitleCacheDurationMs,
  })
  return task
}

async function resolveDoorayComment(parsed, task, config) {
  if (!parsed.commentId) return null
  const cached = doorayCommentAuthorCache.get(parsed.labelKey)
  if (cached && cached.expiresAt > Date.now()) return cached.comment

  const comment = await fetchDoorayCommentAuthor({
    ...parsed,
    projectId: task.projectId,
  }, config)
  doorayCommentAuthorCache.set(parsed.labelKey, {
    comment,
    expiresAt: Date.now() + doorayTaskTitleCacheDurationMs,
  })
  return comment
}

async function readBinaryBody(request, maxBytes) {
  if (requestBinaryBodies.has(request)) return requestBinaryBodies.get(request)
  const content = await readBoundedBody(request, maxBytes, runtimeLifecycle.signal)
  requestBinaryBodies.set(request, content)
  return content
}

function requireUser(request, response) {
  const user = getCurrentUser(request)
  const continuationToken = request[aiAttributionContinuationToken]
  if (user && continuationToken) response.setHeader('X-MNP-AI-Attribution-Continuation', continuationToken)
  if (!user) sendJson(response, 401, { error: '로그인이 필요합니다.' })
  return user
}

function requireSignedInUser(request, response) {
  const user = getSignedInUser(request)
  if (!user) sendJson(response, 401, { error: '로그인이 필요합니다.' })
  return user
}

function requireAdmin(request, response) {
  const user = requireUser(request, response)
  if (!user) return null
  if (user.role !== 'admin') {
    sendJson(response, 403, { error: '관리자 권한이 필요합니다.' })
    return null
  }
  if (isIntegrationActor(user)) {
    sendJson(response, 403, { error: '관리자 기능은 로그인한 관리자만 사용할 수 있습니다.', code: 'ADMIN_SESSION_REQUIRED' })
    return null
  }
  return user
}

function isValidMap(map) {
  if (!map || !Array.isArray(map.nodes) || !Array.isArray(map.edges)) return false
  if (map.nodes.length > 1000 || map.edges.length > 2000) return false
  return map.nodes.every((node) =>
    typeof node?.id === 'string'
    && node.id.length <= 120
    && (node.data?.kind !== 'image' || isValidImageNodeData(node.data?.image))
    && (node.data?.externalLink === undefined
      || (isValidDoorayKnowledgeLinkData(node.data.externalLink)
        && node.data.taskUrl === node.data.externalLink.url))
    && (node.data?.webLink === undefined
      || (node.data.webLink?.provider === 'web'
        && typeof node.data.webLink.url === 'string'
        && node.data.webLink.url.length <= 2_048
        && node.data.taskUrl === node.data.webLink.url))
    && (node.data?.sharedKnowledge === undefined
      || (typeof node.data.sharedKnowledge === 'string' && node.data.sharedKnowledge.length <= sharedKnowledgeMaxLength))
    && (node.data?.sharedKnowledgeReview === undefined
      || isValidSharedKnowledgeReview(node.data.sharedKnowledgeReview))
    && (node.data?.waitingItems === undefined
      || (Array.isArray(node.data.waitingItems)
        && node.data.waitingItems.length <= 20
        && node.data.waitingItems.every((item) =>
          typeof item?.id === 'string'
          && item.id.length > 0
          && item.id.length <= 120
          && typeof item.label === 'string'
          && item.label.trim().length > 0
          && item.label.length <= 120
          && (item.note === undefined || (typeof item.note === 'string' && item.note.length <= 1000))
          && (item.resumeCondition === undefined || (typeof item.resumeCondition === 'string' && item.resumeCondition.length <= 500))
          && typeof item.since === 'string'
          && item.since.length <= 40
          && Number.isFinite(Date.parse(item.since))))))
    && map.edges.every((edge) => typeof edge?.id === 'string' && typeof edge?.source === 'string' && typeof edge?.target === 'string')
}

function normalizeMapRuntimeState(map) {
  if (!map || !Array.isArray(map.nodes) || !Array.isArray(map.edges)) return map
  return {
    ...map,
    nodes: map.nodes.map((node) => {
      const normalized = { ...node }
      delete normalized.selected
      delete normalized.dragging
      delete normalized.measured
      delete normalized.width
      delete normalized.height
      delete normalized.resizing
      return normalized
    }),
    edges: map.edges.map((edge) => {
      const normalized = { ...edge }
      delete normalized.selected
      return normalized
    }),
  }
}

function normalizeMapEdges(map) {
  if (!map || !Array.isArray(map.edges)) return map
  return {
    ...map,
    edges: map.edges.map((edge) => ({
      ...edge,
      type: 'default',
      markerEnd: {
        ...edge.markerEnd,
        type: 'arrowclosed',
        width: 16,
        height: 16,
      },
    })),
  }
}

function normalizeMapAssignees(map) {
  if (!map || !Array.isArray(map.nodes)) return map
  const editorIds = new Set(users.filter((user) => user.role === 'editor').map((user) => user.id))
  return {
    ...map,
    nodes: map.nodes.map((node) => {
      const currentId = node.data?.assigneeId
      if (!currentId) return node
      const normalizedId = currentId === 'kim' ? 'user-editor' : currentId
      if (!editorIds.has(normalizedId)) {
        const data = { ...node.data }
        delete data.assigneeId
        return { ...node, data }
      }
      if (normalizedId !== currentId) return { ...node, data: { ...node.data, assigneeId: normalizedId } }
      return node
    }),
  }
}

function normalizeMapAiConversations(map) {
  if (!map || !Array.isArray(map.nodes)) return map
  return {
    ...map,
    nodes: map.nodes.map((node) => {
      const links = aiConversationLinksFromData(node.data)
      const data = { ...(node.data ?? {}) }
      if (links.length === 0) {
        delete data.aiConversationId
        delete data.aiConversations
        delete data.aiPrimaryConversationId
      } else {
        data.aiConversations = links
        data.aiPrimaryConversationId = primaryAiConversationIdFromData(node.data)
        if (!isAiConversationLinked(data, data.aiConversationId)) data.aiConversationId = links.at(-1).conversationId
      }
      return { ...node, data }
    }),
  }
}

function normalizeMapForPersistence(map) {
  return applyProgressRollup(normalizeMapAiConversations(normalizeMapAssignees(normalizeMapSharedKnowledgeReviews(
    normalizeMapRuntimeState(normalizeMapEdges(map)),
  ))))
}

function normalizeSharedKnowledgeMetadata(existing, map, user, updatedAt) {
  if (!map || !Array.isArray(map.nodes)) return map
  const existingNodes = new Map((existing?.nodes ?? []).map((node) => [node.id, node]))
  const updatedBy = publicUser(user)

  return {
    ...map,
    nodes: map.nodes.map((node) => {
      const data = { ...(node.data ?? {}) }
      const existingData = existingNodes.get(node.id)?.data
      const sharedKnowledge = typeof data.sharedKnowledge === 'string' ? data.sharedKnowledge : ''
      const existingSharedKnowledge = typeof existingData?.sharedKnowledge === 'string' ? existingData.sharedKnowledge : ''

      if (sharedKnowledge !== existingSharedKnowledge || !existingData) {
        if (sharedKnowledge.trim()) {
          data.sharedKnowledgeUpdatedAt = updatedAt
          data.sharedKnowledgeUpdatedBy = updatedBy
        } else {
          delete data.sharedKnowledgeUpdatedAt
          delete data.sharedKnowledgeUpdatedBy
        }
      } else {
        if (existingData.sharedKnowledgeUpdatedAt) data.sharedKnowledgeUpdatedAt = existingData.sharedKnowledgeUpdatedAt
        else delete data.sharedKnowledgeUpdatedAt
        if (existingData.sharedKnowledgeUpdatedBy) data.sharedKnowledgeUpdatedBy = existingData.sharedKnowledgeUpdatedBy
        else delete data.sharedKnowledgeUpdatedBy
      }

      return { ...node, data }
    }),
  }
}

function isValidMapId(mapId) {
  return /^[a-z0-9][a-z0-9-]{0,79}$/.test(mapId)
}

function mapFileForId(mapId) {
  if (!isValidMapId(mapId)) throw new Error('INVALID_MAP_ID')
  return path.join(dataDirectory, `${mapId}.json`)
}

function imageAssetsDirectoryForMap(mapId) {
  if (!isValidMapId(mapId)) throw new Error('INVALID_MAP_ID')
  return path.join(imageAssetsDirectory, mapId)
}

function imageAssetFile(mapId, assetId) {
  if (!isValidImageAssetId(assetId)) throw new Error('INVALID_IMAGE_ASSET_ID')
  return path.join(imageAssetsDirectoryForMap(mapId), assetId)
}

function normalizeTitle(title, fallback = '새 마인드맵') {
  const normalized = String(title ?? '').trim().slice(0, 80)
  return normalized || fallback
}

function defaultMapColor(mapId) {
  const colorIndex = [...mapId].reduce((sum, character) => sum + character.charCodeAt(0), 0) % mapColors.length
  return mapColors[colorIndex]
}

function normalizeMapColor(color, fallback) {
  return mapColors.includes(color) ? color : fallback
}

function mapRootState(map) {
  const hierarchyTargets = new Set((map.edges ?? [])
    .filter((edge) => edge.data?.relation !== 'knowledge')
    .map((edge) => edge.target))
  const root = map.nodes.find((node) => node.data?.kind === 'root' && !hierarchyTargets.has(node.id))
    ?? map.nodes.find((node) => node.data?.kind === 'root')
    ?? map.nodes.find((node) => !hierarchyTargets.has(node.id))
    ?? map.nodes[0]
  const progress = Number(root?.data?.progress)
  return {
    progress: Number.isFinite(progress) ? Math.round(Math.max(0, Math.min(100, progress))) : null,
    status: typeof root?.data?.status === 'string' ? root.data.status : null,
  }
}

function mapSummary(map) {
  const root = mapRootState(map)
  const waitingCount = map.nodes.reduce((count, node) => count + (
    Array.isArray(node.data?.waitingItems)
      ? node.data.waitingItems.filter((item) => typeof item?.label === 'string' && item.label.trim()).length
      : 0
  ), 0)
  return {
    id: map.id,
    title: map.title,
    color: normalizeMapColor(map.color, defaultMapColor(map.id)),
    nodeCount: map.nodes.length,
    rootProgress: root.progress,
    rootStatus: root.status,
    waitingCount,
    version: map.version ?? 1,
    updatedAt: map.updatedAt ?? null,
    updatedBy: map.updatedBy ?? null,
    createdAt: map.createdAt ?? map.updatedAt ?? null,
    createdBy: map.createdBy ?? map.updatedBy ?? null,
    trashedAt: map.trashedAt ?? null,
    trashedBy: map.trashedBy ?? null,
    archivedAt: map.archivedAt ?? null,
    archiveReason: map.archiveReason ?? '',
    lifecycleVersion: map.lifecycleVersion ?? 0,
    predecessorMapIds: map.predecessorMapIds ?? [],
    successorMapIds: map.successorMapIds ?? [],
    reconstructionId: map.reconstructionId ?? null,
  }
}

const documentReads = createDocumentReadStore({ fileForId: mapFileForId })

async function readMapProjection(mapId, options = {}, select = (value) => value.map, selectionKey) {
  const resource = `doc:${mapId}`
  if (storageResources.isQuarantined(resource)) throw storageResourceError('RECOVERY_REQUIRED', '저장 복구가 필요한 문서입니다.')
  const readAfterMapWrite = () => {
    if (!storageJournal.isApplying(resource)) return null
    if (!storageResources.holds(resource, 'read')
      && [...(storageResources.current()?.held.keys() ?? [])].every((key) => key === 'catalog')) {
      return withResources([{ key: resource, mode: 'read' }], () => readMapProjection(mapId, options, select, selectionKey))
    }
    throw Object.assign(storageResourceError('STORAGE_PROCESSING', '문서 저장을 반영 중입니다.'), { status: 503, outcome: 'processing' })
  }
  const pending = readAfterMapWrite()
  if (pending) return pending
  const lifecycle = options?.lifecycleMetadata ?? documentReconstruction?.metadata(mapId) ?? {}
  const key = JSON.stringify([lifecycle, users.filter((user) => user.role === 'editor').map((user) => user.id)])
  const project = (stored) => {
    const map = normalizeMapForPersistence({
      ...stored,
      ...lifecycle,
      id: mapId,
      title: normalizeTitle(stored.title, '새 마인드맵'),
      createdAt: stored.createdAt ?? stored.updatedAt ?? null,
      createdBy: stored.createdBy ?? stored.updatedBy ?? null,
      version: Number.isInteger(stored.version) && stored.version > 0 ? stored.version : 1,
    })
    return { map, summary: { ...mapSummary(map), reconstructionPending: Boolean(map.reconstructionPending) },
      runtime: { id: mapId, trashedAt: map.trashedAt, nodes: map.nodes.flatMap((node) => {
        const links = aiConversationLinksFromData(node.data)
        return links.length ? [{ id: node.id, data: { aiConversations: links } }] : []
      }) } }
  }
  if (storageChanges.has(mapFileForId(mapId))) {
    try { return structuredClone(select(project(JSON.parse(await readFile(mapFileForId(mapId), 'utf8'))))) }
    catch (error) { if (error.code === 'ENOENT') return null; throw error }
  }
  const result = await documentReads.select(mapId, key, project, select, selectionKey)
  // 계획을 읽는 동안 반영이 시작됐으면 읽기 잠금에서 원문을 다시 얻는다.
  return readAfterMapWrite() ?? result
}

async function readMap(mapId, options = {}) {
  return readMapProjection(mapId, options)
}

const documentTrashReview = createDocumentTrashReview({
  listDocumentIds: async () => (await readdir(dataDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && isValidMapId(entry.name.slice(0, -5)))
    .map((entry) => entry.name.slice(0, -5)),
  readDocument: (mapId) => readMapProjection(mapId, {}, ({ map }) => ({
    id: map.id, title: map.title, version: map.version, lifecycleVersion: map.lifecycleVersion,
    archivedAt: map.archivedAt, trashedAt: map.trashedAt, reconstructionPending: map.reconstructionPending,
    nodes: map.nodes.map((node) => ({ id: node.id, label: node.data.label, reference: node.data.reference })),
  })),
})

async function listActiveMapIds() {
  const lifecycle = documentReconstruction?.metadataSnapshot() ?? {}
  return (await readdir(dataDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && isValidMapId(entry.name.slice(0, -5)))
    .map((entry) => entry.name.slice(0, -5))
    .filter((id) => !storageResources.isQuarantined(`doc:${id}`) && !lifecycle[id]?.trashedAt && !lifecycle[id]?.archivedAt && !lifecycle[id]?.reconstructionPending)
}

async function listMaps({ trashedOnly = false, archivedOnly = false, includeArchived = false, includePending = false, includeTrashed = false, lifecycleRetries = 3 } = {}) {
  const visibilityEpoch = storageJournal.visibilityEpoch()
  const lifecycleSnapshot = documentReconstruction?.metadataSnapshot()
  await mkdir(dataDirectory, { recursive: true })
  const entries = await readdir(dataDirectory, { withFileTypes: true })
  if (lifecycleSnapshot && lifecycleSnapshot !== documentReconstruction.metadataSnapshot()) {
    if (lifecycleRetries === 0) throw reconstructionError('문서 전환 중입니다. 목록을 다시 조회하세요.', 409)
    return listMaps({ trashedOnly, archivedOnly, includeArchived, includePending, includeTrashed, lifecycleRetries: lifecycleRetries - 1 })
  }
  const maps = await Promise.all(entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && isValidMapId(entry.name.slice(0, -5)))
    .filter((entry) => !storageResources.isQuarantined(`doc:${entry.name.slice(0, -5)}`))
    .map((entry) => readMapProjection(entry.name.slice(0, -5), { lifecycleMetadata: lifecycleSnapshot?.[entry.name.slice(0, -5)] ?? {} }, (value) => value.summary)))
  if (visibilityEpoch !== storageJournal.visibilityEpoch()) {
    if (lifecycleRetries === 0) throw Object.assign(storageResourceError('STORAGE_PROCESSING', '문서 저장을 반영 중입니다.'), { status: 503, outcome: 'processing' })
    return listMaps({ trashedOnly, archivedOnly, includeArchived, includePending, includeTrashed, lifecycleRetries: lifecycleRetries - 1 })
  }
  const summaries = maps
    .filter((map) => map && (includeTrashed || (trashedOnly ? Boolean(map.trashedAt) : !map.trashedAt))
      && (includePending || !map.reconstructionPending)
      && (archivedOnly ? Boolean(map.archivedAt) : trashedOnly || includeArchived || !map.archivedAt))
    .map(({ reconstructionPending: _pending, ...summary }) => summary)
  if (trashedOnly) {
    return summaries.sort((first, second) => String(second.trashedAt ?? '').localeCompare(String(first.trashedAt ?? '')))
  }
  const documentLayout = await readDocumentLayout(summaries.map((map) => map.id), lifecycleSnapshot)
  const savedOrder = flattenDocumentLayout(documentLayout)
  const orderIndex = new Map(savedOrder.map((mapId, index) => [mapId, index]))
  return summaries.sort((first, second) => {
      const firstIndex = orderIndex.get(first.id)
      const secondIndex = orderIndex.get(second.id)
      if (firstIndex !== undefined || secondIndex !== undefined) {
        if (firstIndex === undefined) return 1
        if (secondIndex === undefined) return -1
        return firstIndex - secondIndex
      }
      return String(second.updatedAt ?? '').localeCompare(String(first.updatedAt ?? ''))
    })
}

function globalSearchRequestFromUrl(url) {
  return normalizeGlobalSearchRequest({
    query: url.searchParams.get('q') ?? '',
    mode: url.searchParams.get('mode') ?? 'ranked',
    cursor: url.searchParams.get('cursor') ?? '',
    limit: url.searchParams.get('limit') ?? undefined,
    mapIds: url.searchParams.getAll('mapId'),
    groupIds: url.searchParams.getAll('groupId'),
    fields: url.searchParams.getAll('field'),
    kinds: url.searchParams.getAll('kind'),
    statuses: url.searchParams.getAll('status'),
    assigneeIds: url.searchParams.getAll('assigneeId'),
    isWork: url.searchParams.get('isWork') ?? undefined,
    hasWaitingItems: url.searchParams.get('hasWaitingItems') ?? undefined,
  })
}

async function globalSearchResponse(url) {
  const request = globalSearchRequestFromUrl(url)
  const summaries = await listMaps()
  const maps = (await Promise.all(summaries.map((summary) => readMap(summary.id)))).filter(Boolean)
  const sourceMapIds = [...new Set(maps.flatMap((map) => (map.nodes ?? [])
    .map((node) => node.data?.reference?.mapId)
    .filter((mapId) => typeof mapId === 'string' && isValidMapId(mapId))))]
  const missingSourceMapIds = sourceMapIds.filter((mapId) => !maps.some((map) => map.id === mapId))
  const referencedMaps = (await Promise.all(missingSourceMapIds.map(async (mapId) => {
    try {
      return await readMap(mapId)
    } catch {
      return null
    }
  }))).filter(Boolean)
  const sourceMaps = [...maps, ...referencedMaps]
  const needsComments = request.mode === 'ranked'
    && request.normalizedQuery
    && (request.filters.fields.length === 0 || request.filters.fields.includes('comments'))
  const commentsByMap = new Map()
  if (needsComments) {
    await Promise.all(sourceMaps.filter((map) => !map.trashedAt).map(async (map) => {
      commentsByMap.set(map.id, await listComments(map.id))
    }))
  }
  const documentLayout = await readDocumentLayout(summaries.map((summary) => summary.id))
  return searchGlobalContent({
    maps,
    sourceMaps,
    commentsByMap,
    documentLayout,
    users,
    publicBaseUrl,
    request,
  })
}

function defaultDocumentLayout(mapIds) {
  return {
    version: 1,
    items: mapIds.map((id) => ({ type: 'map', id })),
    groups: [],
  }
}

function isValidDocumentGroupId(groupId) {
  return typeof groupId === 'string' && /^group-[a-zA-Z0-9_-]{1,100}$/.test(groupId)
}

function normalizeDocumentLayout(value, mapIds) {
  const existingMapIds = new Set(mapIds)
  if (Array.isArray(value)) {
    const orderedIds = [...new Set(value.filter((mapId) => typeof mapId === 'string' && existingMapIds.has(mapId)))]
    return defaultDocumentLayout([...orderedIds, ...mapIds.filter((mapId) => !orderedIds.includes(mapId))])
  }
  if (!value || typeof value !== 'object') return defaultDocumentLayout(mapIds)

  const usedMapIds = new Set()
  const groups = []
  const groupsById = new Map()
  for (const candidate of Array.isArray(value.groups) ? value.groups : []) {
    const id = candidate?.id
    const name = typeof candidate?.name === 'string' ? candidate.name.trim() : ''
    if (!isValidDocumentGroupId(id) || !name || name.length > 80 || groupsById.has(id)) continue
    const group = {
      id,
      name,
      mapIds: [...new Set((Array.isArray(candidate.mapIds) ? candidate.mapIds : [])
        .filter((mapId) => typeof mapId === 'string' && existingMapIds.has(mapId) && !usedMapIds.has(mapId)))],
    }
    group.mapIds.forEach((mapId) => usedMapIds.add(mapId))
    groups.push(group)
    groupsById.set(id, group)
  }

  const items = []
  const usedGroupIds = new Set()
  for (const candidate of Array.isArray(value.items) ? value.items : []) {
    if (candidate?.type === 'group' && groupsById.has(candidate.id) && !usedGroupIds.has(candidate.id)) {
      items.push({ type: 'group', id: candidate.id })
      usedGroupIds.add(candidate.id)
    } else if (candidate?.type === 'map'
      && existingMapIds.has(candidate.id)
      && !usedMapIds.has(candidate.id)) {
      items.push({ type: 'map', id: candidate.id })
      usedMapIds.add(candidate.id)
    }
  }

  groups.forEach((group) => {
    if (!usedGroupIds.has(group.id)) items.push({ type: 'group', id: group.id })
  })
  mapIds.forEach((mapId) => {
    if (!usedMapIds.has(mapId)) items.push({ type: 'map', id: mapId })
  })
  return { version: 1, items, groups }
}

function flattenDocumentLayout(layout) {
  const groupsById = new Map(layout.groups.map((group) => [group.id, group]))
  return layout.items.flatMap((item) => item.type === 'map'
    ? [item.id]
    : groupsById.get(item.id)?.mapIds ?? [])
}

function isCompleteDocumentLayout(layout, mapIds) {
  if (!layout || layout.version !== 1 || !Array.isArray(layout.items) || !Array.isArray(layout.groups)) return false
  if (layout.groups.length > 100 || layout.items.length > mapIds.length + layout.groups.length) return false
  const groupIds = new Set()
  const assignedMapIds = new Set()
  for (const group of layout.groups) {
    if (!isValidDocumentGroupId(group?.id)
      || groupIds.has(group.id)
      || typeof group.name !== 'string'
      || !group.name.trim()
      || group.name.trim().length > 80
      || !Array.isArray(group.mapIds)) return false
    groupIds.add(group.id)
    for (const mapId of group.mapIds) {
      if (typeof mapId !== 'string' || assignedMapIds.has(mapId)) return false
      assignedMapIds.add(mapId)
    }
  }
  const listedGroupIds = new Set()
  for (const item of layout.items) {
    if (item?.type === 'group') {
      if (!groupIds.has(item.id) || listedGroupIds.has(item.id)) return false
      listedGroupIds.add(item.id)
    } else if (item?.type === 'map') {
      if (typeof item.id !== 'string' || assignedMapIds.has(item.id)) return false
      assignedMapIds.add(item.id)
    } else {
      return false
    }
  }
  return listedGroupIds.size === groupIds.size
    && assignedMapIds.size === mapIds.length
    && mapIds.every((mapId) => assignedMapIds.has(mapId))
}

async function readDocumentLayout(mapIds, lifecycleSnapshot) {
  try {
    const stored = JSON.parse(await readFile(mapOrderFile, 'utf8'))
    return normalizeDocumentLayout(documentReconstruction?.projectLayout(stored, mapIds, lifecycleSnapshot) ?? stored, mapIds)
  } catch (error) {
    if (error?.code === 'ENOENT') return defaultDocumentLayout(mapIds)
    throw error
  }
}

async function writeDocumentLayout(layout) {
  await mkdir(dataDirectory, { recursive: true })
  const temporaryFile = `${mapOrderFile}.${randomBytes(6).toString('hex')}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(layout, null, 2)}\n`, 'utf8')
  await replaceFileWithRetry(temporaryFile, mapOrderFile)
}

async function reconcileDocumentLayout(mapIds) {
  const layout = await readDocumentLayout(mapIds)
  await writeDocumentLayout(layout)
  return layout
}

async function writeStoredMap(mapId, payload, reconstructionCreate = false) {
  storageResources.assert(`doc:${mapId}`)
  if (!reconstructionCreate) documentReconstruction?.assertWritable(mapId)
  await mkdir(dataDirectory, { recursive: true })
  const mapFile = mapFileForId(mapId)
  const temporaryFile = `${mapFile}.${randomBytes(6).toString('hex')}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  if (!reconstructionCreate) documentReconstruction?.assertWritable(mapId)
  await replaceFileWithRetry(temporaryFile, mapFile)
  documentReads.invalidate(mapId)
}

async function migrateStoredMapEdges() {
  await mkdir(dataDirectory, { recursive: true })
  const entries = await readdir(dataDirectory, { withFileTypes: true })
  let migratedDocuments = 0
  let migratedEdges = 0
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json') || entry.name.startsWith('_')) continue
    const mapId = entry.name.slice(0, -5)
    if (!isValidMapId(mapId) || documentReconstruction?.isUnavailable(mapId) || storageResources.isQuarantined(`doc:${mapId}`)) continue
    await withDocument(mapId, async () => {
    const stored = JSON.parse(await readFile(path.join(dataDirectory, entry.name), 'utf8'))
    if (!isValidMap(stored)) return
    const normalized = normalizeMapEdges(stored)
    const changedEdges = stored.edges.filter((edge, index) => JSON.stringify(edge) !== JSON.stringify(normalized.edges[index])).length
    if (changedEdges === 0) return
    await writeStoredMap(mapId, normalized)
    migratedDocuments += 1
    migratedEdges += changedEdges
    })
  }
  return { migratedDocuments, migratedEdges }
}

async function migrateStoredMapCreationMetadata() {
  await mkdir(dataDirectory, { recursive: true })
  const entries = await readdir(dataDirectory, { withFileTypes: true })
  let migratedDocuments = 0
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json') || entry.name.startsWith('_')) continue
    const mapId = entry.name.slice(0, -5)
    if (!isValidMapId(mapId) || documentReconstruction?.isUnavailable(mapId) || storageResources.isQuarantined(`doc:${mapId}`)) continue
    await withDocument(mapId, async () => {
    const stored = JSON.parse(await readFile(path.join(dataDirectory, entry.name), 'utf8'))
    if (!isValidMap(stored) || stored.createdAt && stored.createdBy) return

    let earliestRevision = null
    try {
      const revisionDirectory = revisionDirectoryForMap(mapId)
      const revisionEntries = await readdir(revisionDirectory, { withFileTypes: true })
      for (const { name } of selectRevisionFiles(revisionEntries.filter((entry) => entry.isFile()).map((entry) => entry.name))) {
        const revision = await readRevisionFile(revisionDirectory, name)
        if (revision?.mapId !== mapId || !isValidMap(revision.map)) continue
        if (!earliestRevision || String(revision.archivedAt).localeCompare(String(earliestRevision.archivedAt)) < 0) earliestRevision = revision
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }

    const createdAt = earliestRevision?.map?.createdAt
      ?? earliestRevision?.map?.updatedAt
      ?? earliestRevision?.archivedAt
      ?? stored.updatedAt
      ?? serverStartedAt
    const createdBy = earliestRevision?.map?.createdBy
      ?? earliestRevision?.map?.updatedBy
      ?? earliestRevision?.archivedBy
      ?? stored.updatedBy
      ?? systemUser
    await writeStoredMap(mapId, { ...stored, createdAt, createdBy })
    migratedDocuments += 1
    })
  }
  return { migratedDocuments }
}

async function readStoredArray(filePath) {
  try {
    const value = JSON.parse(await readFile(filePath, 'utf8'))
    return Array.isArray(value) ? value : []
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
}

async function writeStoredArray(filePath, value) {
  const resource = resourceForFile(filePath)
  if (!storageResources.holds(resource, 'write')) {
    if (resource.startsWith('doc:') || resource.startsWith('notification:') || storageChanges.current()) storageResources.assert(resource)
    return withResources([resource], () => storageChanges.detached(() => storageChanges.run(() => writeStoredArray(filePath, value))))
  }
  const commentMapId = path.dirname(filePath) === commentsDirectory ? path.basename(filePath, '.json') : null
  if (commentMapId) documentReconstruction?.assertWritable(commentMapId)
  await mkdir(path.dirname(filePath), { recursive: true })
  const temporaryFile = `${filePath}.${randomBytes(5).toString('hex')}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  if (commentMapId) documentReconstruction?.assertWritable(commentMapId)
  await replaceFileWithRetry(temporaryFile, filePath)
}

async function readStoredRecord(filePath) {
  try {
    const value = JSON.parse(await readFile(filePath, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

async function writeStoredRecord(filePath, value) {
  const resource = resourceForFile(filePath)
  if (!storageResources.holds(resource, 'write')) {
    return withResources([resource], () => storageChanges.detached(() => storageChanges.run(() => writeStoredRecord(filePath, value))))
  }
  await mkdir(path.dirname(filePath), { recursive: true })
  const temporaryFile = `${filePath}.${randomBytes(5).toString('hex')}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await replaceFileWithRetry(temporaryFile, filePath)
}

function serializedUser(user) {
  return {
    ...user,
    passwordHash: Buffer.isBuffer(user.passwordHash) ? user.passwordHash.toString('hex') : String(user.passwordHash ?? ''),
  }
}

async function persistUsers() {
  return persistSharedState(usersFile, () => users.map(serializedUser))
}

function persistSessions() {
  return persistSharedState(sessionsFile, () => [...sessions.entries()].filter(([, session]) => session.persistent && session.expiresAt > Date.now()).map(([tokenHash, session]) => ({ tokenHash, userId: session.userId, expiresAt: session.expiresAt })))
}

function persistAiAttributions() {
  return persistSharedState(aiAttributionsFile, () => [...aiAttributions.entries()].filter(([, attribution]) => attribution.expiresAt > Date.now()).map(([tokenHash, attribution]) => ({ tokenHash, ...attribution })))
}

function persistAiConversationAttributions() {
  return persistSharedState(aiConversationAttributionsFile, () => [...aiConversationAttributions.values()]
    .sort((first, second) => String(first.mapId).localeCompare(String(second.mapId))
      || String(first.cardId).localeCompare(String(second.cardId))))
}

function persistAiConversationOrigins() {
  return persistSharedState(aiConversationOriginsFile, () => [...aiConversationOrigins.values()]
    .sort((first, second) => String(first.linkedAt).localeCompare(String(second.linkedAt))
      || String(first.conversationId).localeCompare(String(second.conversationId))))
}

function persistAiDelegations() {
  return persistSharedState(aiDelegationsFile, () => [...aiDelegations.values()]
    .sort((first, second) => String(first.createdAt).localeCompare(String(second.createdAt))))
}

async function removeLegacyAiCompletionNotifications() {
  let removed = 0
  for (const user of users) {
    await withResources([`notification:${user.id}`], () => storageChanges.run(async () => {
    const file = notificationFileForUser(user.id)
    const stored = await readStoredArray(file)
    const remaining = stored.filter((item) => item.type !== AI_DELEGATION_COMPLETION_NOTIFICATION_TYPE)
    if (remaining.length === stored.length) return
    await writeStoredArray(file, remaining)
    removed += stored.length - remaining.length
    }))
  }
  return removed
}

let completedHistoryCleanup = null
function cleanupCompletedAiHistory() {
  if (process.env.MNP_COMPLETED_AI_CLEANUP_DISABLED === '1') return Promise.resolve({ disabled: true })
  if (completedHistoryCleanup) return completedHistoryCleanup
  const keys = sharedAiStateFiles.map(resourceForFile)
  const fingerprint = () => storageDigest({ delegations: [...aiDelegations.values()], instructions: [...groupDocumentInstructions.values()],
    local: localWorkspacePoolManager.state, remote: remoteWorkspacePool.state })
  completedHistoryCleanup = (async () => {
    const snapshot = await withResources(keys, async () => {
      const leases = { ...localWorkspacePoolManager.state?.leases, ...remoteWorkspacePool.state?.leases }
      const records = structuredClone([...aiDelegations.values()])
      const unfinishedLeases = Object.values(leases).filter((lease) => !['completed', 'cancelled'].includes(lease.status))
      const occupiedLeaseIds = referencedHistoryIds(unfinishedLeases, new Set(Object.keys(leases)))
      for (const state of [localWorkspacePoolManager.state, remoteWorkspacePool.state]) {
        if (state?.integrationLeaseId) occupiedLeaseIds.add(state.integrationLeaseId)
        for (const current of Object.values(state?.workspaces ?? {})) if (current.leaseId) occupiedLeaseIds.add(current.leaseId)
      }
      const ids = completedDelegationIds(records, { leases,
        busy: (id) => aiDelegationActions.has(id) || integrationRecoveryQueue.running.has(id),
        extraReferences: [...groupDocumentInstructions.values(), ...unfinishedLeases], protectedLeaseIds: occupiedLeaseIds,
        remoteLeaseIds: new Set(Object.keys(remoteWorkspacePool.state?.leases ?? {})),
      })
      const protectedLeaseIds = referencedHistoryIds([...records.filter((item) => !ids.has(item.id)), ...groupDocumentInstructions.values()], new Set(Object.keys(leases)))
      const localIds = completedWorkspaceLeaseIds(localWorkspacePoolManager.state, { protectedLeaseIds })
      const remoteIds = completedWorkspaceLeaseIds(remoteWorkspacePool.state, { protectedLeaseIds, remote: true })
      const localLeases = structuredClone(Object.fromEntries([...localIds].map((id) => [id, localWorkspacePoolManager.state.leases[id]])))
      const remoteLeases = structuredClone(Object.fromEntries([...remoteIds].map((id) => [id, remoteWorkspacePool.state.leases[id]])))
      return { ids, records, protectedLeaseIds, localIds, remoteIds, localLeases, remoteLeases, fingerprint: fingerprint() }
    })
      const { ids, records, protectedLeaseIds, localIds, remoteIds, localLeases, remoteLeases } = snapshot
      const backups = path.join(dataDirectory, '_completed-ai-cleanup-backups')
      if (ids.size || localIds.size || remoteIds.size) {
        const localResultFiles = await readCompletedJobResults(localWorkspacePoolManager.registry?.sharedRoot, localLeases)
        await saveHistoryCleanupBackup(backups, {
          delegations: records.filter((item) => ids.has(item.id)), localLeases, remoteLeases, localResultFiles,
        })
      }
      const confirmed = await withResources(keys, async () => {
      if (fingerprint() !== snapshot.fingerprint) return false
      if (ids.size) {
        await aiDelegationRequestFailures.preserveResolutionsBeforeCleanup(ids, aiDelegations)
        const nextReceipts = new Map(aiRequestReceipts)
        for (const record of records) if (ids.has(record.id)) nextReceipts.set(record.id, completedRequestReceipt(record))
        // 중복 방지 정보를 먼저 저장한다. 중간 종료 시 상세 이력 정리는 다음 실행에서 반복할 수 있다.
        await writeStoredArray(aiRequestReceiptsFile, [...nextReceipts.values()])
        const receiptFile = await open(aiRequestReceiptsFile, 'r+')
        try { await receiptFile.sync() } finally { await receiptFile.close() }
        for (const [id, receipt] of nextReceipts) aiRequestReceipts.set(id, receipt)
        for (const id of ids) aiDelegations.delete(id)
        try { await persistAiDelegations() } catch (error) {
          for (const record of records) if (ids.has(record.id)) aiDelegations.set(record.id, record)
          throw error
        }
        for (const id of ids) aiDelegationWaitPolls.delete(id)
      }
      return true
      })
      if (!confirmed) return { deferred: true, reasonCode: 'CLEANUP_STATE_CHANGED' }
      const local = await localWorkspacePoolManager.pruneCompletedLeases({ protectedLeaseIds,
        allowedLeaseIds: localIds, expectedLeases: localLeases })
      const remote = await remoteWorkspacePool.pruneCompletedLeases({ protectedLeaseIds,
        allowedLeaseIds: remoteIds, expectedLeases: remoteLeases })
      await pruneHistoryCleanupBackups(backups)
      if (ids.size || local.removed || remote.removed) console.log('[AI history cleanup]', JSON.stringify({
        delegations: ids.size, localLeases: local.removed, remoteLeases: remote.removed,
        resultFilesFailed: local.resultFilesFailed,
      }))
      return { delegations: ids.size, local, remote }
  })().finally(() => { completedHistoryCleanup = null })
  return completedHistoryCleanup
}

function persistGroupDocumentInstructions() {
  return persistSharedState(groupDocumentInstructionsFile, () => [...groupDocumentInstructions.values()]
    .sort((first, second) => String(first.createdAt).localeCompare(String(second.createdAt))))
}

function persistAiWorkspaceHistories() {
  return persistSharedState(aiWorkspaceHistoriesFile, () => [...aiWorkspaceHistories.entries()]
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([key, workspaces]) => { const [userId, machineId] = JSON.parse(key); return { userId, machineId, workspaces } }))
}

// 메인 머신 ID는 MnP가 실행되는 PC를 가리킨다. 호스트명이 바뀌어도 등록을 유지하려면 MNP_MACHINE_ID로 고정한다.
function mainMachineDescriptor() {
  const configured = String(process.env.MNP_MACHINE_ID ?? '').trim()
  const derived = configured || hostname()
  const machineId = derived.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
  return {
    machineId: machineId || 'main',
    label: String(process.env.MNP_MACHINE_LABEL ?? '').trim() || hostname() || '메인 머신',
    platform: process.platform,
  }
}

function persistMachineRegistry() {
  return persistSharedState(machineRegistryFile, () => serializeMachineRegistry(machineRegistry))
}

function persistDistributedWorkSettings() {
  return persistSharedState(distributedWorkSettingsFile, () => [...distributedWorkSettings.entries()]
    .sort(([firstUserId], [secondUserId]) => firstUserId.localeCompare(secondUserId))
    .map(([userId, settings]) => ({ userId, ...settings })))
}

async function loadMachineRegistry() {
  machineRegistry = ensureMainMachine(
    normalizeMachineRegistry(await readStoredArray(machineRegistryFile)),
    mainMachineDescriptor(),
  )
  await persistMachineRegistry()
}

async function loadDistributedWorkSettings() {
  const storedSettings = await readStoredArray(distributedWorkSettingsFile)
  for (const settings of storedSettings) {
    if (typeof settings?.userId !== 'string' || !users.some((user) => user.id === settings.userId)) continue
    distributedWorkSettings.set(settings.userId, normalizeDistributedWorkSettings(settings))
  }
  await persistDistributedWorkSettings()
}

// Runner는 하트비트와 오퍼레이션 대기마다 접속 시각을 남긴다.
// 하트비트 기본 간격이 60초, long-poll이 25초이므로 이 정도면 정상 동작 중에는 끊김으로 보이지 않는다.
const runnerOnlineWithinMs = 150_000

function isLoopbackHostname(value) {
  const normalized = String(value ?? '').trim().toLowerCase().replace(/^\[|\]$/g, '')
  return normalized === 'localhost' || normalized === '::1' || normalized.startsWith('127.')
}

// Runner는 브라우저와 같은 공개 주소를 쓴다.
// 개발 서버가 0.0.0.0에 바인딩되어 /api를 로컬 API로 프록시하므로 API 포트를 LAN에 열 필요가 없다.
// 프록시에 timeout을 설정하지 않았기 때문에 long-poll도 그대로 통과한다.
const runnerApiBaseUrl = publicBaseUrl
const runnerApiLanReachable = (() => {
  try {
    return !isLoopbackHostname(new URL(runnerApiBaseUrl).hostname)
  } catch {
    return false
  }
})()

function machineViewer(user) {
  // 원본 사용자로 바꾸기 전에 연동 경로 여부를 확인한다. 메인 머신 위임 허용(mainMachineAllowed)은 그대로 둔다.
  const integrationActor = isIntegrationActor(user)
  user = users.find((item) => item.id === user.id) ?? user
  return { userId: user.id, isAdmin: user.role === 'admin' && !integrationActor, mainMachineAllowed: mainMachineAllowed(user) }
}

function userDistributedWork(user) {
  return resolveDistributedWorkSettings(distributedWorkSettings.get(user.id), machineRegistry, machineViewer(user))
}

// 실행 전 실패 반환의 위임 쪽 근거다. 실패 위임에 실행 흔적이 없고 같은 lease를 쓰는 다른 진행 중 위임이 없어야 한다.
function unstartedReleaseDelegationEvidence(lease, machineId) {
  const delegation = aiDelegations.get(lease.requestId)
  const otherActive = [...aiDelegations.values()].some((item) => item.id !== lease.requestId
    && item.workspaceLease?.leaseId === lease.leaseId && !aiDelegationIsTerminal(item))
  return { delegation, ok: !otherActive && aiDelegationUnstartedWorkspaceEvidence(delegation, lease, { machineId }) }
}

// 화면에서 실행 전 실패 반환을 확인할 때 보여 줄 최소 lease 값이다. 실제 반환 여부는 요청 때 서버가 다시 판정한다.
function remoteWorkspaceLeaseSummary(leaseId, machineId) {
  const lease = leaseId ? remoteWorkspacePool.state?.leases?.[leaseId] : null
  if (!lease || lease.status === 'completed' || lease.ownership?.machineId !== machineId) return null
  const { delegation, ok } = unstartedReleaseDelegationEvidence(lease, machineId)
  return { leaseId: lease.leaseId, requestId: lease.requestId, generation: lease.ownership.generation, baseCommit: lease.baseCommit,
    status: lease.status, delegationState: delegation?.state ?? null, failureReasonCode: delegation?.failureReasonCode ?? null,
    unstartedReleaseCandidate: ['quarantined', 'release-pending'].includes(lease.status) && ok }
}

// 소유자 표시와 접속 상태는 화면에서만 쓰므로 순수 모듈이 아니라 응답 단계에서 붙인다.
function machineRegistryResponse(user) {
  const registry = publicMachineRegistry(machineRegistry)
  const now = Date.now()
  return {
    ...registry,
    remoteWorkspaceCoordinatorId: remoteWorkspacePool.state?.coordinatorId ?? null,
    remotePools: (remoteWorkspacePool.snapshot().remotePools ?? []).filter((pool) => machineManageableBy(machineRegistry, pool.machineId, machineViewer(user)))
      .map((pool) => ({ ...pool, workspaces: pool.workspaces.map((worker) => ({ ...worker, lease: remoteWorkspaceLeaseSummary(worker.leaseId, pool.machineId) })) })),
    runner: {
      apiUrl: runnerApiBaseUrl,
      lanReachable: runnerApiLanReachable,
      onlineWithinMs: runnerOnlineWithinMs,
    },
    machines: registry.machines.map((machine) => ({
      ...machine,
      ownerName: users.find((candidate) => candidate.id === machine.ownerUserId)?.name ?? null,
      manageable: machineManageableBy(machineRegistry, machine.machineId, machineViewer(user)),
      // 메인 머신은 Runner 없이 루프백으로 직접 호출하므로 접속 상태가 없다.
      online: machine.role === 'main'
        ? null
        : machine.lastSeenAt !== null && now - Date.parse(machine.lastSeenAt) <= runnerOnlineWithinMs,
    })),
  }
}

function requireRunnerMachine(request, response, machineId) {
  const token = runnerBearerToken(request)
  if (!token || !verifyMachineToken(machineRegistry, machineId, token)) {
    sendJson(response, 401, { error: 'Runner 인증에 실패했습니다.' })
    return null
  }
  return findMachine(machineRegistry, machineId)
}

function runnerBearerToken(request) {
  const authorization = String(request.headers.authorization ?? '')
  return authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
}

async function decommissionEditorMachines(editorId, { remove = false } = {}) {
  const machineIds = machineRegistry.machines
    .filter((machine) => machine.machineId !== machineRegistry.mainMachineId && machine.ownerUserId === editorId)
    .map((machine) => machine.machineId)
  if (machineIds.length === 0) return

  const machineIdSet = new Set(machineIds)
  const now = new Date().toISOString()
  machineRegistry = {
    ...machineRegistry,
    machines: remove
      ? machineRegistry.machines.filter((machine) => !machineIdSet.has(machine.machineId))
      : machineRegistry.machines.map((machine) => (
        machineIdSet.has(machine.machineId)
          ? { ...machine, enabled: false, tokenHash: null, updatedAt: now }
          : machine
      )),
  }
  for (const machineId of machineIds) {
    clearRunnerRuntimeRouting(machineId)
    machineOperationQueue.cancelMachine(
      machineId,
      remove ? '머신 소유자 계정이 삭제되었습니다.' : '머신 소유자 계정이 비활성화되었습니다.',
    )
  }
  for (const [userId, settings] of distributedWorkSettings) {
    if (!machineIdSet.has(settings.defaultMachineId)) continue
    distributedWorkSettings.set(userId, { ...settings, defaultMachineId: null })
  }
  await Promise.all([persistMachineRegistry(), persistDistributedWorkSettings()])
}

// 하트비트와 오퍼레이션 조회는 자주 오므로 실제 값이 바뀔 때만 저장한다.
async function noteMachineSeen(machineId) {
  const previous = findMachine(machineRegistry, machineId)?.lastSeenAt
  const updated = touchMachine(machineRegistry, machineId)
  if (updated === machineRegistry) return
  machineRegistry = updated
  if (previous && Date.now() - Date.parse(previous) < 60_000) return
  await persistMachineRegistry()
}

async function loadAiAttributions() {
  const now = Date.now()
  const storedAttributions = await readStoredArray(aiAttributionsFile)
  for (const attribution of storedAttributions) {
    if (!/^[a-f0-9]{64}$/.test(String(attribution?.tokenHash ?? ''))) continue
    if (!Number.isFinite(attribution?.expiresAt) || attribution.expiresAt <= now) continue
    const hasDocumentScope = isValidMapId(attribution?.mapId) && typeof attribution?.cardId === 'string' && attribution.cardId
    const hasConversationScope = validAiConversationId(attribution?.conversationId)
    if (!hasDocumentScope && !hasConversationScope) continue
    if (typeof attribution?.authorName !== 'string' || !attribution.authorName.trim()) continue
    const { tokenHash, ...value } = attribution
    aiAttributions.set(tokenHash, value)
  }
  await persistAiAttributions()
}

async function loadAiConversationAttributions() {
  const storedAttributions = await readStoredArray(aiConversationAttributionsFile)
  for (const attribution of storedAttributions) {
    if (!isValidMapId(attribution?.mapId) || typeof attribution?.cardId !== 'string' || !attribution.cardId) continue
    if (typeof attribution?.conversationId !== 'string' || !attribution.conversationId) continue
    if (typeof attribution?.authorName !== 'string' || !attribution.authorName.trim()) continue
    aiConversationAttributions.set(conversationAttributionKey(attribution.mapId, attribution.cardId), attribution)
  }
  await persistAiConversationAttributions()
}

async function loadAiConversationOrigins() {
  const storedOrigins = await readStoredArray(aiConversationOriginsFile)
  for (const storedOrigin of storedOrigins) rememberAiConversationOrigin(storedOrigin)
  await persistAiConversationOrigins()
}

async function recoverAiConversationOrigins() {
  const candidates = []
  for (const summary of await listMaps()) {
    const map = await readMap(summary.id)
    if (!map || map.trashedAt) continue
    for (const node of map.nodes) {
      for (const link of aiConversationLinksFromData(node.data)) {
        candidates.push({
          conversationId: link.conversationId,
          mapId: map.id,
          cardId: node.id,
          startedBy: link.startedBy?.id ?? null,
          linkedAt: link.startedAt ?? link.linkedAt,
          workspace: link.workspace,
          homeMachineId: link.homeMachineId ?? machineRegistry.mainMachineId,
        })
      }
    }
  }
  candidates.sort((first, second) => String(first.linkedAt ?? '').localeCompare(String(second.linkedAt ?? ''))
    || String(first.mapId).localeCompare(String(second.mapId))
    || String(first.cardId).localeCompare(String(second.cardId)))
  for (const candidate of candidates) rememberAiConversationOrigin(candidate)
  await persistAiConversationOrigins()
}

async function loadAiDelegations() {
  for (const receipt of await readStoredArray(aiRequestReceiptsFile)) {
    if (isValidAiDelegationId(receipt?.id)) aiRequestReceipts.set(receipt.id, receipt)
  }
  const storedDelegations = await readStoredArray(aiDelegationsFile)
  let rejectedCount = 0
  let repairedCount = 0
  for (const delegation of storedDelegations) {
    if (!isValidAiDelegationId(delegation?.id)) {
      rejectedCount += 1
      continue
    }
    if (!isValidMapId(delegation?.mapId)
      || typeof delegation?.parentCardId !== 'string'
      || typeof delegation?.targetCardId !== 'string'
      || typeof delegation?.parentConversationId !== 'string'
      || typeof delegation?.targetConversationId !== 'string') {
      rejectedCount += 1
      continue
    }
    const normalized = {
      ...delegation,
      parentHomeMachineId: normalizeMachineId(delegation.parentHomeMachineId)
        || conversationHomeMachineId(delegation.parentConversationId),
      targetHomeMachineId: normalizeMachineId(delegation.targetHomeMachineId)
        || conversationHomeMachineId(delegation.targetConversationId),
      ...(delegation.state === 'completed' && delegation.parentDispatchState !== 'completed'
        ? { parentDispatchState: 'completed' }
        : {}),
    }
    if (['failed', 'parent-wake-failed'].includes(normalized.state) && aiDelegationLimitState(normalized)) {
      normalized.attemptHistory = aiDelegationAttemptHistory(delegation, '재시도 가능한 외부 제한 대기 상태로 복원')
      normalized.state = aiDelegationLimitState(normalized)
    }
    if (JSON.stringify(normalized) !== JSON.stringify(delegation)) repairedCount += 1
    aiDelegations.set(normalized.id, normalized)
  }
  if (rejectedCount > 0) {
    console.warn(`[AI delegation storage] ${rejectedCount}개 항목을 무시했으며 원본 파일은 덮어쓰지 않았습니다.`)
  }
  if (repairedCount > 0) {
    await persistAiDelegations()
    console.log(`[AI delegation storage] ${repairedCount}개 위임의 저장 상태를 보정했습니다.`)
  }
}

async function loadAiWorkspaceHistories() {
  const storedHistories = await readStoredArray(aiWorkspaceHistoriesFile)
  // 구버전 서버 이력은 메인에서만 사용했다. 서브 머신이나 계정 기본 머신으로 복제하지 않는다.
  // 명시적 머신 기록(빈 목록 포함)이 구버전 기록보다 우선한다.
  for (const history of [...storedHistories].sort((a, b) => Number(Boolean(a?.machineId)) - Number(Boolean(b?.machineId)))) {
    if (typeof history?.userId !== 'string' || !Array.isArray(history.workspaces)
      || !users.some((user) => user.id === history.userId)) continue
    const machineId = Object.hasOwn(history, 'machineId') ? normalizeMachineId(history.machineId) : machineRegistry.mainMachineId
    if (!machineId) continue
    const workspaces = normalizeAiWorkspaceHistory(history.workspaces)
    aiWorkspaceHistories.set(JSON.stringify([history.userId, machineId]), workspaces)
  }
  await persistAiWorkspaceHistories()
}

async function loadSessions() {
  const now = Date.now()
  const storedSessions = await readStoredArray(sessionsFile)
  for (const session of storedSessions) {
    if (!/^[a-f0-9]{64}$/.test(String(session?.tokenHash ?? ''))) continue
    if (!Number.isFinite(session?.expiresAt) || session.expiresAt <= now) continue
    if (!users.some((user) => user.id === session.userId && user.active !== false)) continue
    sessions.set(session.tokenHash, {
      userId: session.userId,
      expiresAt: session.expiresAt,
      persistent: true,
    })
  }
  await persistSessions()
}

async function loadIntegrationToken() {
  await mkdir(dataDirectory, { recursive: true })
  try {
    const stored = (await readFile(integrationTokenFile, 'utf8')).trim()
    if (stored.length >= 32) return stored
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }

  const token = randomBytes(32).toString('base64url')
  await writeFile(integrationTokenFile, `${token}\n`, { encoding: 'utf8', mode: 0o600 })
  return token
}

async function discoverAionUiBaseUrl() {
  try {
    const record = JSON.parse(await readFile(aionUiDiscoveryFile, 'utf8'))
    const port = Number(record?.port)
    if (record?.schemaVersion !== 1 || record?.host !== '127.0.0.1' || !Number.isInteger(port) || port < 1 || port > 65_535) {
      return null
    }
    return `http://127.0.0.1:${port}`
  } catch (error) {
    if (error?.code !== 'ENOENT' && error instanceof SyntaxError === false) {
      console.warn('[AionUi discovery]', error)
    }
    return null
  }
}

async function aionUiCandidateBaseUrls() {
  const discoveredBaseUrl = await discoverAionUiBaseUrl()
  return [...new Set([
    ...configuredAionUiBaseUrls,
    discoveredBaseUrl,
    activeAionUiBaseUrl,
    ...fallbackAionUiBaseUrls,
  ].filter(Boolean))]
}

async function fetchAionUi(pathname, { timeoutMs = 8_000, method = 'GET', body, strictJson = false, noMutationRetry = false, singleTarget = false } = {}) {
  runtimeLifecycle.throwIfStopping()
  let lastError = null
  let lastResponseError = null
  const candidates = await aionUiCandidateBaseUrls()
  for (const baseUrl of singleTarget ? candidates.slice(0, 1) : candidates) {
    runtimeLifecycle.throwIfStopping()
    try {
      const response = await fetch(`${baseUrl}${pathname}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.any([runtimeLifecycle.signal, AbortSignal.timeout(timeoutMs)]),
      })
      const responseBody = await response.json().catch((error) => {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        if (strictJson) throw Object.assign(new Error('AionUi JSON 응답을 확인하지 못했습니다.', { cause: error }), { code: 'AIONUI_INVALID_JSON', status: response.status >= 400 ? response.status : 502 })
        return {}
      })
      if (!response.ok || responseBody?.success === false) {
        const requestError = new Error(`AIONUI_REQUEST_FAILED:${response.status}`)
        requestError.status = response.status
        requestError.code = responseBody?.error?.code ?? responseBody?.code ?? null
        throw requestError
      }
      activeAionUiBaseUrl = baseUrl
      return responseBody?.data ?? responseBody
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      // 자격 증명·query·본문은 포함하지 않고 실제 연결 대상의 origin만 진단에 남긴다.
      try { error.requestOrigin = new URL(baseUrl).origin } catch { /* 잘못된 주소 원문은 기록하지 않는다. */ }
      if (noMutationRetry && method !== 'GET') throw error
      lastError = error
      if (Number.isInteger(error?.status)) lastResponseError = error
    }
  }
  throw lastResponseError ?? lastError ?? new Error('AIONUI_REQUEST_FAILED')
}

// 세션 메시지 중계 대상. 서브 머신은 Runner 토큰이 있어야 오퍼레이션을 받을 수 있다.
function sessionMessageRelayMachines() {
  const now = Date.now()
  return machineRegistry.machines.map((machine) => {
    const main = machine.machineId === machineRegistry.mainMachineId
    return {
      machineId: machine.machineId,
      label: machine.label,
      role: main ? 'main' : 'sub',
      enabled: main || (machine.enabled !== false && Boolean(machine.tokenHash)),
      online: main || Boolean(machine.lastSeenAt && now - Date.parse(machine.lastSeenAt) <= runnerOnlineWithinMs),
    }
  })
}

// 메인 머신과 서브 머신의 유일한 분기점이다.
// 메인은 기존과 같이 루프백으로 직접 호출하고, 서브는 Runner가 가져갈 오퍼레이션 큐에 넣는다.
// 서브 머신의 AionUi는 inbound 주소를 열지 않으므로 메인에서 직접 호출할 수 없다.
function fetchAionUiOn(machineId, pathname, options = {}) {
  const budget = currentStorageBudget()
  if (!budget || budget.preparing) return fetchAionUiOnUnbounded(machineId, pathname, options)
  return budget.wait(() => fetchAionUiOnUnbounded(machineId, pathname, {
    ...options, timeoutMs: Math.max(1, Math.min(options.timeoutMs ?? 8_000, budget.remaining())),
  }))
}

function fetchAionUiOnUnbounded(machineId, pathname, options = {}) {
  if (runtimeLifecycle.signal.aborted) return Promise.reject(runtimeLifecycle.signal.reason)
  if (options.method === 'POST' && pathname === '/api/internal/external-conversation-dispatches'
    && [options.body?.targetConversationId, options.body?.actorConversationId].some((id) => aiConversationRemoval.isRemoving(id))) {
    return Promise.reject(conversationRemovalError('삭제를 확인 중인 대화에는 새 작업을 전달할 수 없습니다.'))
  }
  const targetMachineId = normalizeMachineId(machineId)
  if (!targetMachineId || targetMachineId === machineRegistry.mainMachineId) {
    return fetchAionUi(pathname, options)
  }

  const machine = findMachine(machineRegistry, targetMachineId)
  if (!machine) {
    return Promise.reject(new MachineOperationError(
      `${targetMachineId} 머신이 등록되어 있지 않습니다.`,
      { reasonCode: 'MACHINE_UNREGISTERED' },
    ))
  }
  if (!machine.enabled) {
    return Promise.reject(new MachineOperationError(
      `${machine.label} 머신이 비활성화되어 있습니다.`,
      { reasonCode: 'MACHINE_DISABLED' },
    ))
  }
  if (!machine.tokenHash) {
    return Promise.reject(new MachineOperationError(
      `${machine.label} 머신에 Runner 토큰이 발급되지 않았습니다.`,
      { reasonCode: 'RUNNER_NOT_CONFIGURED' },
    ))
  }

  try {
    return machineOperationQueue.enqueue(targetMachineId, {
      method: options.method ?? 'GET',
      pathname,
      body: options.body,
      timeoutMs: options.timeoutMs,
    }).completion
  } catch (error) {
    return Promise.reject(error)
  }
}

function fetchAionCoreDispatchCapabilities(machineId = machineRegistry.mainMachineId) {
  const targetMachineId = normalizeMachineId(machineId) || machineRegistry.mainMachineId
  const pendingRequest = aionCoreDispatchCapabilitiesRequests.get(targetMachineId)
  if (pendingRequest) return pendingRequest
  const cached = aionCoreDispatchCapabilitiesCaches.get(targetMachineId)
  if (cached && Date.now() - cached.cachedAt < aionCoreDispatchCapabilitiesCacheMs) {
    return Promise.resolve(cached.value)
  }
  const request = fetchAionUiOn(targetMachineId, '/api/internal/external-conversation-dispatches/capabilities', {
    timeoutMs: 3_000,
  })
    .then((capabilities) => {
      aionCoreDispatchCapabilitiesCaches.set(targetMachineId, { value: capabilities, cachedAt: Date.now() })
      return capabilities
    })
    .catch((error) => {
      aionCoreDispatchCapabilitiesCaches.delete(targetMachineId)
      throw error
    })
    .finally(() => {
      aionCoreDispatchCapabilitiesRequests.delete(targetMachineId)
    })
  aionCoreDispatchCapabilitiesRequests.set(targetMachineId, request)
  return request
}

async function aionCoreSupportsWorkspaceLease(machineId = machineRegistry.mainMachineId) {
  try {
    const targetMachineId = normalizeMachineId(machineId) || machineRegistry.mainMachineId
    const capabilities = await fetchAionCoreDispatchCapabilities(targetMachineId)
    const remote = targetMachineId !== machineRegistry.mainMachineId
    return capabilities?.workspaceLeaseVersion >= (remote ? 3 : 2)
      && (!remote || capabilities?.remoteWorkspaceOwnership === true)
      && capabilities?.atomicWorkspaceRebind === true
      && capabilities?.releasesRuntimeOnTerminal === true
  } catch {
    return false
  }
}

async function aionCoreSupportsExplicitCompletionAfterInterruption(machineId = machineRegistry.mainMachineId) {
  try {
    const capabilities = await fetchAionCoreDispatchCapabilities(machineId)
    return capabilities?.schemaVersion >= 3
      && capabilities?.explicitCompletionAfterInterruption === true
  } catch {
    return false
  }
}

async function protectAionUiConversationTitle(conversationId, title, machineId = conversationHomeMachineId(conversationId)) {
  const protectedConversation = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    body: { name: title, name_source: 'user' },
  })
  if (String(protectedConversation?.id ?? '') !== conversationId
    || String(protectedConversation?.name ?? '') !== title
    || protectedConversation?.name_source !== 'user') {
    throw new Error('AIONUI_CONVERSATION_TITLE_NOT_PROTECTED')
  }
}

function delegationSourceForRequest(scope, mapId) {
  if (!scope.conversationId) {
    return scope.mapId === mapId && scope.cardId
      ? { mapId, cardId: scope.cardId, conversationId: null, startedBy: null, source: 'legacy-mcp-process' }
      : null
  }
  const origin = aiConversationOrigins.get(scope.conversationId)
  if (!origin || origin.mapId !== mapId) return null
  return { ...origin, source: 'conversation-origin' }
}

async function resolveOrRememberDelegationSource(scope, mapId, map) {
  const existing = delegationSourceForRequest(scope, mapId)
  if (existing || !scope.conversationId || scope.mapId !== mapId || !scope.cardId
    || !map.nodes.some((node) => node.id === scope.cardId)) return existing
  const origin = rememberAiConversationOrigin({
    conversationId: scope.conversationId,
    mapId,
    cardId: scope.cardId,
    startedBy: scope.editorId,
    linkedAt: new Date().toISOString(),
  })
  if (!origin) return null
  await persistAiConversationOrigins()
  return { ...origin, source: 'conversation-origin' }
}

function delegationParentAttribution(request, source, parentCard, fallbackUser) {
  const scope = integrationRequestScope(request)
  const token = String(request.headers['x-mnp-ai-attribution'] ?? '').trim()
  const tokenAttribution = token ? aiAttributions.get(sessionTokenKey(token)) : null
  const currentAttribution = aiConversationAttributions.get(conversationAttributionKey(source.mapId, source.cardId))
  const transientAttribution = [...aiAttributions.values()].find((candidate) =>
    candidate.conversationId === source.conversationId
    && candidate.mapId === source.mapId
    && candidate.cardId === source.cardId)
  const matchingAttribution = [tokenAttribution, transientAttribution, currentAttribution]
    .find((candidate) => candidate
      && candidate.mapId === source.mapId
      && candidate.cardId === source.cardId
      && (!source.conversationId || candidate.conversationId === source.conversationId)
      && (!scope.editorId || candidate.startedBy === scope.editorId))
  const conversationLink = source.conversationId
    ? aiConversationLinksFromData(parentCard.data).find((link) => link.conversationId === source.conversationId)
    : null
  const conversationId = source.conversationId ?? matchingAttribution?.conversationId
  if (!conversationId) return null
  return {
    ...(matchingAttribution ?? {}),
    mapId: source.mapId,
    cardId: source.cardId,
    conversationId,
    homeMachineId: conversationHomeMachineId(conversationId, conversationLink ?? source),
    startedBy: matchingAttribution?.startedBy
      ?? source.startedBy
      ?? conversationLink?.startedBy?.id
      ?? fallbackUser.id,
    selection: matchingAttribution?.selection ?? conversationLink ?? null,
    workspace: matchingAttribution?.selection?.workspace
      ?? matchingAttribution?.workspace
      ?? conversationLink?.workspace
      ?? source.workspace
      ?? null,
  }
}

function isHierarchyDescendant(map, parentCardId, targetCardId) {
  const childrenByParent = new Map()
  for (const edge of map.edges.filter((edge) => edge.data?.relation !== 'knowledge')) {
    const children = childrenByParent.get(edge.source) ?? []
    children.push(edge.target)
    childrenByParent.set(edge.source, children)
  }
  const pending = [...(childrenByParent.get(parentCardId) ?? [])]
  const visited = new Set()
  while (pending.length > 0) {
    const cardId = pending.shift()
    if (!cardId || visited.has(cardId)) continue
    if (cardId === targetCardId) return true
    visited.add(cardId)
    pending.push(...(childrenByParent.get(cardId) ?? []))
  }
  return false
}

async function delegationCreateSelection(targetCard, requestedSelection, parentAttribution, machineId, { inheritClaudeAccount = false, policyRule = null, policy } = {}) {
  const linkedConversations = aiConversationLinksFromData(targetCard.data)
  const latestLink = [...linkedConversations].reverse()
    .find((link) => conversationHomeMachineId(link.conversationId, link) === machineId)
  const inheritParentWorkspace = conversationHomeMachineId(
    parentAttribution?.conversationId,
    parentAttribution,
  ) === machineId
  const parentSelection = inheritParentWorkspace || !parentAttribution?.selection
    ? parentAttribution?.selection
    : { ...parentAttribution.selection, workspace: null }
  const parentFallback = inheritParentWorkspace || !parentAttribution
    ? parentAttribution
    : { ...parentAttribution, selection: parentSelection, workspace: null }
  const loadCatalog = async () => {
    const [agents, providers, rawMcpServers] = await Promise.all([
      fetchAionUiOn(machineId, '/api/agents/management'),
      fetchAionUiOn(machineId, '/api/providers'),
      fetchAionUiOn(machineId, '/api/mcp/servers'),
    ])
    const normalizedAgents = (Array.isArray(agents) ? agents : [])
      .filter((agent) => agent?.enabled !== false && agent?.installed === true)
      .map((agent) => normalizeAionUiAgent(agent, Array.isArray(providers) ? providers.filter((item) => item?.enabled !== false) : []))
    return { normalizedAgents, rawMcpServers }
  }
  // 위임 규칙이 있으면 CLI·모델·사고 강도는 규칙 한 행으로 정하고, 모드는 같은 CLI의 값만 물려받는다.
  // 기술·MCP·작업 디렉토리·Claude 계정은 기존 상속을 그대로 쓴다.
  let catalog = policyRule ? await loadCatalog() : null
  const policySelection = policyRule ? applyAiDelegationPolicyRule({
    rule: policyRule, agents: catalog.normalizedAgents, requested: requestedSelection, inherited: [latestLink, parentSelection], policy,
  }) : null
  const selection = mergeAiDelegationSelections(
    policySelection ? { ...(requestedSelection ?? {}), ...policySelection } : requestedSelection,
    latestLink,
    parentSelection,
    parentFallback,
  )
  if (!selection) throw new AionUiExternalLaunchPayloadError('새 AI 대화에 사용할 AI 종류와 모델을 확인할 수 없습니다.')
  if (policySelection) Object.assign(selection, { mode: policySelection.mode, thoughtLevel: policySelection.thoughtLevel })
  // AI 종류·모델의 재사용과 작업 디렉토리의 상속은 별개다. 과거 하위 카드의
  // 폴더가 사용자가 새 상위 대화에서 선택한 프로젝트를 덮어쓰지 않게 한다.
  selection.workspace = aiDelegationNewWorkspace(requestedSelection, parentFallback, latestLink)

  catalog ??= await loadCatalog()
  const { normalizedAgents, rawMcpServers } = catalog
  const resolvedAgent = normalizedAgents.find((agent) => agent.id === selection.agent.id)
  const resolvedModel = resolvedAgent?.models.find((model) => model.id === selection.model.id)
  if (!resolvedAgent || !resolvedModel) {
    throw new AionUiExternalLaunchPayloadError('새 AI 대화에 사용할 AI 종류 또는 모델을 AionUi에서 확인할 수 없습니다.')
  }
  selection.agent = { id: resolvedAgent.id, label: resolvedAgent.name }
  selection.model = { id: resolvedModel.id, label: resolvedModel.label }
  selection.providerId = resolvedModel.providerId ?? (policySelection ? null : selection.providerId)
  // 위임·그룹 지시에서 이번 요청에 명시한 계정은 정책보다 우선한다. 생략하면 기존 정책·상속을 따른다.
  // 같은 카드의 대화 인계(inheritClaudeAccount)는 정책을 적용하지 않고 호출자가 정한 계정만 쓴다.
  const explicitClaudeAccountId = inheritClaudeAccount ? null : resolveExplicitClaudeAccount({
    backend: resolvedAgent.backend, accounts: resolvedAgent.claudeAccounts,
    accountId: requestedSelection?.claudeAccountId, accountNumber: requestedSelection?.claudeAccountNumber,
  })
  if (explicitClaudeAccountId) {
    selection.claudeAccountId = explicitClaudeAccountId
  } else if (inheritClaudeAccount && resolvedAgent.backend === 'claude') {
    const accountId = selection.claudeAccountId || DEFAULT_CLAUDE_ACCOUNT_ID
    if (accountId !== DEFAULT_CLAUDE_ACCOUNT_ID && !resolvedAgent.claudeAccounts?.some((account) => account.id === accountId)) {
      throw cardConversationStartError('CARD_CONVERSATION_START_CLAUDE_ACCOUNT_INVALID',
        '선택하거나 상속할 Claude 계정을 확인할 수 없습니다. 기본 계정으로 변경하지 않았습니다. 계정 설정을 확인한 뒤 새 requestId로 요청하세요.', 400)
    }
    // 단일 계정 환경도 default는 유효하다. 목록 조회 실패를 다른 계정 사용으로 우회하지 않는다.
    selection.claudeAccountId = accountId
  } else {
    selection.claudeAccountId = resolveClaudeAccountSelection({
      accounts: resolvedAgent.claudeAccounts,
      requested: selection.claudeAccountId,
      ...(inheritClaudeAccount ? {} : { policyAccountId: aiClaudeAccountPolicy.get(machineId).others, enforcePolicy: true }),
    })
  }
  selection.claudeAccount = findClaudeAccount(resolvedAgent.claudeAccounts, selection.claudeAccountId)

  const mcpServers = normalizeAionUiMcpServers(rawMcpServers)
  const requiredMcpIds = mcpServers.filter((server) => server.required).map((server) => server.id)
  selection.mcpIds = [...new Set([...selection.mcpIds, ...requiredMcpIds])]
  return selection
}

function issueDelegatedAttribution({ mapId, cardId, conversationId, selection, startedBy, homeMachineId }) {
  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const attribution = {
    authorName: formatAiAuthorName(selection.agent.label, selection.model.label, selection.claudeAccount),
    agentId: selection.agent.id,
    agentName: selection.agent.label,
    modelId: selection.model.id,
    modelName: selection.model.label,
    providerId: selection.providerId,
    mapId,
    cardId,
    homeMachineId,
    startedBy,
    selection: {
      agent: selection.agent,
      model: selection.model,
      providerId: selection.providerId,
      ...(selection.mode ? { mode: selection.mode } : {}),
      ...(selection.thoughtLevel ? { thoughtLevel: selection.thoughtLevel } : {}),
      skills: selection.enabledSkillIds.map((id) => ({ id, label: id })),
      mcpServers: selection.mcpIds.map((id) => ({ id, label: id })),
      workspace: selection.workspace,
      ...(selection.claudeAccountId ? { claudeAccountId: selection.claudeAccountId } : {}),
    },
    createdAt: now,
    expiresAt: now + aiAttributionDurationMs,
    ...(conversationId ? { conversationId } : {}),
  }
  aiAttributions.set(sessionTokenKey(token), attribution)
  return { token, attribution }
}

// 담당 머신 이동으로 시작한 대화에는 이전 담당을 알린다. 이전 담당의 맥락은 이어지지 않는다.
function primaryMachineChangeInstruction(machineChange) {
  if (!machineChange?.previousConversationId) return ''
  return `# 담당 머신 이동

사용자 결정으로 이 카드의 담당을 ${machineLabel(machineChange.previousMachineId)}의 대화 \`${machineChange.previousConversationId}\`에서 ${machineLabel(machineChange.targetMachineId)}의 이 대화로 옮겼습니다. 이전 담당 대화의 맥락은 이 대화에 이어지지 않습니다. 이전 작업 내용이 필요하면 카드 기록과 mindnprogress_get_ai_conversation_transcript(conversationId=\`${machineChange.previousConversationId}\`)로 확인하세요.

`
}

function buildDelegatedInstruction({ mapId, cardId, editorId, attributionToken, instruction, workspaceLease, sourceConversation, machineChange = null }) {
  const workspaceInstruction = buildWorkspaceInstruction(workspaceLease)
  const resultInstruction = instruction.includes(AI_DELEGATION_RESULT_INSTRUCTION) ? '' : `${AI_DELEGATION_RESULT_INSTRUCTION}\n\n`
  return prependAiConversationSource(`# MindNProgress 하위 카드 위임 작업 요청

${MNP_CONTEXT_BOOTSTRAP_INSTRUCTION}

이 요청은 상위 카드의 AI가 현재 하위 카드에 실행을 위임한 것이므로, 일반적인 다음 작업 제안에 그치지 말고 아래 "상위 AI 지시"를 실제로 수행하세요. \`editorId\`와 \`attributionToken\`은 이후 MindNProgress MCP 작업이 끝날 때까지 유지하세요.

- mapId: \`${mapId}\`
- cardId: \`${cardId}\`
- editorId: \`${editorId}\`
- attributionToken: \`${attributionToken}\`

MCP 조회 결과의 \`guide\`, \`selection.taskLinks.startupInspection\`, \`selection.aiWorkCoordination\`과 \`nextStep\`을 확인하고 따르세요. 관련 카드를 수정하기 전에는 AI 작업 상태를 확인하고, 실행 결과는 카드 댓글에 기록하세요. 상위 AI가 맡긴 범위에서 수행하고, 분석·제안만 요청받았다면 구현으로 확대하지 마세요.

${SHARED_KNOWLEDGE_WRITE_INSTRUCTION}

이 위임 실행이 사용자의 중지로 끊긴 뒤 같은 대화에서 직접 이어진 경우, 단순 질의 응답이나 중간 보고는 위임 완료가 아닙니다. 실제 위임 작업과 카드 기록, 필요한 작업공간 체크포인트까지 모두 끝낸 마지막 턴에서만 최종 답변 직전에 \`mindnprogress_complete_ai_delegation\`을 호출하세요. 중단 없이 진행된 최초 실행에는 이 완료 신호가 필요하지 않습니다.

MCP 도구를 사용할 수 없거나 문서 또는 카드를 찾지 못하면 임의로 추측하지 말고 확인 가능한 범위만 수행한 뒤 제약을 명확히 남기세요.

${resultInstruction}${workspaceInstruction ? `${workspaceInstruction}\n` : ''}

${primaryMachineChangeInstruction(machineChange)}# 상위 AI 지시

${instruction.trim()}`, 'delegation', sourceConversation)
}

function sendGroupDocumentInstructionResponse(response, statusCode, reasonCode, message, payload = {}) {
  return sendJson(response, statusCode, groupDocumentInstructionResponseBody(statusCode, reasonCode, message, payload))
}

function groupDocumentInstructionReason(instruction) {
  if (instruction.state === 'queued') return {
    reasonCode: instruction.rootHandoff ? instruction.reasonCode : 'GROUP_DOCUMENT_INSTRUCTION_QUEUED',
    message: instruction.message ?? '대상 문서 루트 AI가 현재 응답 중이어서 지시 전문을 대기열에 보관했습니다. 유휴 상태가 되면 같은 지시를 자동 전달합니다.',
  }
  if (instruction.state === 'delivered') return {
    reasonCode: instruction.reasonCode ?? 'GROUP_DOCUMENT_INSTRUCTION_DELIVERED',
    message: instruction.message ?? '그룹 문서 지시 전문을 대상 문서 루트 AI 대화에 전달했습니다. 전달 성공은 문서 업무 완료를 의미하지 않습니다.',
  }
  if (instruction.state === 'replied') return {
    reasonCode: instruction.reasonCode ?? 'GROUP_DOCUMENT_INSTRUCTION_REPLIED',
    message: instruction.message ?? '대상 문서 루트 AI가 지시 전문에 응답했습니다. 응답과 실제 카드·하위 위임 결과를 함께 검수하세요.',
  }
  return {
    reasonCode: instruction.reasonCode ?? 'GROUP_DOCUMENT_INSTRUCTION_FAILED',
    message: instruction.message ?? '그룹 문서 지시 전문을 전달하지 못했습니다.',
  }
}

async function updateGroupDocumentInstruction(id, updates) {
  return withResources([resourceForFile(groupDocumentInstructionsFile)], () => storageChanges.run(async () => {
  const current = groupDocumentInstructions.get(id)
  if (!current) return null
  const changed = Object.entries(updates).some(([key, value]) => JSON.stringify(current[key]) !== JSON.stringify(value))
  if (!changed) return current
  const next = { ...current, ...updates, updatedAt: new Date().toISOString() }
  storageChanges.onRollback(() => groupDocumentInstructions.set(id, current))
  groupDocumentInstructions.set(id, next)
  await persistGroupDocumentInstructions()
  broadcastEvent({ type: 'group-document-instruction-changed', instruction: groupDocumentInstructionPublicView(next) })
  return next
  }))
}

async function groupDocumentInstructionMaps(instruction) {
  const [parentMap, targetMap] = await Promise.all([
    readMap(instruction.parentMapId),
    readMap(instruction.targetMapId),
  ])
  const parentCard = parentMap?.nodes.find((node) => node.id === instruction.parentCardId)
  const targetCard = targetMap?.nodes.find((node) => node.id === instruction.targetCardId)
  return { parentMap, targetMap, parentCard, targetCard }
}

async function validateQueuedGroupDocumentInstruction(instruction) {
  const { parentMap, targetMap, parentCard, targetCard } = await groupDocumentInstructionMaps(instruction)
  if (!parentMap || parentMap.trashedAt || !targetMap || targetMap.trashedAt || !parentCard || !targetCard) {
    return { valid: false, reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_CARD_NOT_FOUND', message: '총괄 문서 또는 대상 문서의 루트 카드를 찾을 수 없습니다.' }
  }
  if (instruction.targetConversationRole !== 'auxiliary') {
    if (Object.hasOwn(instruction, 'expectedPrimaryConversationId')
      && primaryAiConversationIdFromData(targetCard.data) !== instruction.expectedPrimaryConversationId) {
      return { valid: false, reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_PRIMARY_CHANGED', message: '대기 중 담당 대화가 변경되어 지시를 전달하지 않았습니다. 최신 담당을 확인해 주세요.' }
    }
    if (!instruction.primaryResolution || instruction.strategy !== 'new') {
      const target = resolveGroupInstructionConversation(targetCard.data, { strategy: instruction.strategy, conversationId: instruction.requestedConversationId })
      if (!target.valid) return target
    }
  }
  const groupId = await groupProjects.authorizeDocumentInstruction(parentMap, parentCard.id, targetMap, targetCard.id)
  if (groupId !== instruction.groupId) {
    return { valid: false, reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_SCOPE_CHANGED', message: '그룹 소속, 총괄 문서 또는 대상 문서 루트가 변경되어 대기 중인 지시를 전달하지 않았습니다.' }
  }
  const groupContext = await groupProjects.context(groupId)
  if (groupContext.project.version !== instruction.groupProjectVersion
    || parentMap.version !== instruction.sourceRevision
    || targetMap.version !== instruction.targetRevision) {
    return { valid: false, reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_REVISION_CONFLICT', message: '대기 중 그룹 기준 또는 문서 버전이 변경되어 지시를 전달하지 않았습니다. 최신 기준으로 지시 전문을 다시 검토하세요.' }
  }
  return { valid: true, parentMap, targetMap, parentCard, targetCard }
}

async function targetReadyForGroupDocumentInstruction(instruction, targetCard) {
  if (instruction.strategy === 'resume') {
    if (!isAiConversationLinked(targetCard.data, instruction.requestedConversationId)) return false
    try {
      const conversation = await fetchAiConversationRuntime(instruction.requestedConversationId,
        aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === instruction.requestedConversationId))
      return normalizeAiConversationRuntime(instruction.requestedConversationId, conversation).state === 'idle'
    } catch (shutdownError) {
      throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
      return false
    }
  }
  const workStates = await aiConversationWorkStates(instruction.targetMapId, [targetCard.id])
  return workStates?.cards?.every((card) => ['idle', 'unlinked'].includes(card.state)) === true
}

async function linkGroupDocumentInstructionConversation({ instruction, targetMap, targetCard, targetConversationId, selection, attribution, user, runtimePolicyVerification }) {
  rememberAiConversationOrigin({
    conversationId: targetConversationId,
    mapId: targetMap.id,
    cardId: targetCard.id,
    startedBy: attribution.startedBy,
    linkedAt: new Date().toISOString(),
    homeMachineId: instruction.targetHomeMachineId,
  })
  aiConversationAttributions.set(conversationAttributionKey(targetMap.id, targetCard.id), {
    mapId: targetMap.id,
    cardId: targetCard.id,
    conversationId: targetConversationId,
    authorName: attribution.authorName,
    agentId: attribution.agentId,
    agentName: attribution.agentName,
    modelId: attribution.modelId,
    modelName: attribution.modelName,
    providerId: attribution.providerId,
    homeMachineId: instruction.targetHomeMachineId,
    startedBy: attribution.startedBy,
    linkedAt: new Date().toISOString(),
    refreshedAt: new Date().toISOString(),
  })
  await Promise.all([persistAiAttributions(), persistAiConversationAttributions(), persistAiConversationOrigins()])
  if (instruction.strategy !== 'new') {
    const linked = await linkAiDelegationConversation({ map: targetMap, targetCard, targetConversationId, strategy: 'resume',
      selection, user, runtimePolicyVerification })
    return { mapVersion: linked.updatedMap.version, linkError: linked.linkError }
  }

  const latestMap = await readMap(targetMap.id)
  const latestTargetCard = latestMap?.nodes.find((node) => node.id === targetCard.id)
  if (!latestMap || latestMap.trashedAt || !latestTargetCard) {
    return { mapVersion: targetMap.version, linkError: '새 대화는 생성됐지만 대상 문서 루트가 변경되어 연결하지 못했습니다.' }
  }
  const conversationLink = normalizeAiConversationLink({
    conversationId: targetConversationId,
    homeMachineId: instruction.targetHomeMachineId,
    agent: selection.agent,
    model: selection.model,
    providerId: selection.providerId,
    mode: selection.mode,
    thoughtLevel: selection.thoughtLevel,
    skills: selection.enabledSkillIds.map((skillId) => ({ id: skillId, label: skillId })),
    mcpServers: selection.mcpIds.map((mcpId) => ({ id: mcpId, label: mcpId })),
    workspace: selection.workspace,
    claudeAccountId: selection.claudeAccountId,
    requestPreview: instruction.instructionPreview,
    startedBy: { id: attribution.startedBy, label: users.find((candidate) => candidate.id === attribution.startedBy)?.name ?? attribution.startedBy },
    startedAt: new Date().toISOString(),
    linkedAt: new Date().toISOString(),
  })
  try {
    const makePrimary = instruction.targetConversationRole !== 'auxiliary'
    if (makePrimary && Object.hasOwn(instruction, 'expectedPrimaryConversationId')
      && primaryAiConversationIdFromData(latestTargetCard.data) !== instruction.expectedPrimaryConversationId) {
      return { mapVersion: latestMap.version, linkError: '새 대화 생성 중 담당이 변경되어 담당 연결을 덮어쓰지 않았습니다.' }
    }
    const updatedMap = await linkStoredConversation(targetMap.id, targetCard.id, targetConversationId, conversationLink, user, { makePrimary })
    broadcastEvent({
      type: 'ai-conversation-linked', mapId: targetMap.id, nodeId: targetCard.id,
      conversationId: targetConversationId, conversation: conversationLink,
      sourceClientId: null, updatedAt: updatedMap.updatedAt, updatedBy: publicUser(user),
    })
    return { mapVersion: updatedMap.version, linkError: null }
  } catch (error) {
    console.warn('[Group document instruction conversation link]', error)
    return { mapVersion: latestMap.version, linkError: '지시 대화는 생성됐지만 대상 문서 루트의 대화 목록에 연결하지 못했습니다.' }
  }
}

async function advanceRootConversationHandoff(instruction) {
  const handoff = instruction.rootHandoff
  const wait = (reasonCode, message, patch = {}) => updateGroupDocumentInstruction(instruction.id, {
    state: 'queued', reasonCode, message, ...patch,
  })
  const fail = (reasonCode, message) => updateGroupDocumentInstruction(instruction.id, { state: 'failed', reasonCode, message })
  try {
    // 담당 연결과 인계 ready는 같은 트랜잭션으로 저장된다. 서로 다른 시점의 값을 섞어 실패로 판단하지 않는다.
    const { parentMap, targetMap, parentCard, targetCard, start } = await withResources([
      { key: `doc:${instruction.parentMapId}`, mode: 'read' }, { key: `doc:${instruction.targetMapId}`, mode: 'read' },
      { key: resourceForFile(cardConversationStartsFile), mode: 'read' },
    ], async () => ({ ...await groupDocumentInstructionMaps(instruction),
      start: [...cardConversationStartRecords.values()].find((item) => item.requestId === handoff.requestId
        && item.policyInstructionId === instruction.id) }))
    if (!parentMap || parentMap.trashedAt || !targetMap || targetMap.trashedAt || targetMap.archivedAt || !parentCard || !targetCard) {
      return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_CARD_CHANGED', '인계 대상 문서를 찾을 수 없거나 편집할 수 없습니다.')
    }
    const groupId = await groupProjects.authorizeDocumentInstruction(parentMap, parentCard.id, targetMap, targetCard.id)
    const group = await groupProjects.context(groupId)
    if (groupId !== instruction.groupId || group.project.version !== instruction.groupProjectVersion
      || parentMap.version !== instruction.sourceRevision || !rootHandoffDocumentMatches(targetMap, targetCard.id, handoff)) {
      return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_REVISION_CHANGED', '인계 대기 중 문서 내용 또는 그룹 기준이 변경되었습니다. 기존 담당을 유지하며 새 업무를 전달하지 않았습니다.')
    }
    const primary = primaryAiConversationIdFromData(targetCard.data)
    if (primary !== handoff.predecessorConversationId && primary !== start?.conversationId) {
      return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_PRIMARY_CHANGED', '인계 중 사용자가 담당 대화를 변경하여 자동 전환을 중단했습니다.')
    }
    if (start) {
      if (['failed', 'closed'].includes(start.state)) return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_FAILED', `후속 대화 인계가 종료되었습니다: ${start.reasonCode}`)
      if (start.state !== 'ready') {
        cardConversationStarts.continue(start.id)
        return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_ACCEPTANCE_PENDING', '후속 대화의 인수 확인과 실제 실행 설정 확인을 기다리고 있습니다.', {
          rootHandoff: { ...handoff, conversationId: start.conversationId ?? null, startState: start.state, reasonCode: start.reasonCode ?? null },
        })
      }
      if (primary !== start.conversationId || !start.acceptedAt) {
        return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_UNCONFIRMED', '후속 대화의 인수 또는 담당 연결을 확인하지 못했습니다.')
      }
      const linked = aiConversationLinksFromData(targetCard.data).find((item) => item.conversationId === start.conversationId)
      const conversation = await fetchAiConversationRuntime(start.conversationId, linked)
      if (normalizeAiConversationRuntime(start.conversationId, conversation).state !== 'idle') {
        return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_TURN_PENDING', '후속 대화의 인수 확인 턴이 끝나기를 기다리고 있습니다.')
      }
      const health = await inspectAiConversationContextHealth(start.conversationId, conversation, instruction.targetHomeMachineId,
        { excludeInstructionId: instruction.id }, instruction.primaryPolicyModelId)
      return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_COMPLETED', '루트 담당 인계를 완료했습니다. 보관한 업무 지시를 새 담당에게 전달합니다.', {
        strategy: 'resume', requestedConversationId: start.conversationId, expectedPrimaryConversationId: start.conversationId,
        targetRevision: targetMap.version, conversationAssessmentId: health.assessmentId, contextOverride: null,
        resumeRuntimePolicy: { modelId: start.requestedConfig.modelId, thoughtLevelId: start.requestedConfig.thoughtLevelId },
        rootHandoff: { ...handoff, conversationId: start.conversationId, acceptedAt: start.acceptedAt, completedAt: new Date().toISOString() },
      })
    }
    if (cardConversationHandoffBusy(handoff.predecessorConversationId, instruction.id)) {
      return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_WORK_PENDING', '기존 담당의 위임·복구·완료 보고가 끝나기를 기다리고 있습니다. 새 업무 지시는 보관했습니다.')
    }
    if (!handoff.requestedAt) {
      const linked = aiConversationLinksFromData(targetCard.data).find((item) => item.conversationId === handoff.predecessorConversationId)
      const conversation = await fetchAiConversationRuntime(handoff.predecessorConversationId, linked)
      if (normalizeAiConversationRuntime(handoff.predecessorConversationId, conversation).state !== 'idle') {
        return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_TARGET_BUSY', '기존 담당의 현재 응답이 끝나면 인계 준비를 요청합니다.')
      }
      // 원격 요청 이전에 의도를 저장한다. 응답 유실 뒤에는 같은 operation을 조회하며 중복 전송하지 않는다.
      const saved = await wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_REQUESTED', '기존 담당에게 루트 대화 인계를 요청했습니다.', {
        rootHandoff: { ...handoff, requestedAt: new Date().toISOString() },
      })
      try {
        await fetchAionUiOn(instruction.targetHomeMachineId, '/api/internal/external-conversation-dispatches', {
          method: 'POST', timeoutMs: 30_000, strictJson: true, singleTarget: true, noMutationRetry: true,
          body: { operationId: handoff.operationId, actorConversationId: handoff.predecessorConversationId,
            strategy: 'resume', targetConversationId: handoff.predecessorConversationId, instruction: buildRootHandoffRequest(instruction) },
        })
      } catch (error) { throwIfRuntimeStopping(error, runtimeLifecycle.signal) }
      return saved
    }
    const dispatch = await fetchAionUiOn(instruction.targetHomeMachineId,
      `/api/internal/external-conversation-dispatches/${encodeURIComponent(handoff.operationId)}`, { strictJson: true, singleTarget: true })
    if (dispatch.operationId !== handoff.operationId || dispatch.conversationId !== handoff.predecessorConversationId) {
      return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_DISPATCH_MISMATCH', '인계 준비 실행의 대화와 요청 ID가 일치하지 않습니다.')
    }
    if (['completed', 'failed', 'recovery_required', 'waiting_resume'].includes(dispatch.state)) {
      // 상태 조회 도중 기존 담당이 인계를 접수했다면 다음 주기에 해당 접수 건을 확인한다.
      if ([...cardConversationStartRecords.values()].some((item) => item.requestId === handoff.requestId
        && item.policyInstructionId === instruction.id)) return instruction
      return fail('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_NOT_SUBMITTED', '기존 담당이 후속 대화 인계를 접수하지 못했습니다. 기존 대화의 응답을 확인하세요. 새 업무는 실행하지 않았습니다.')
    }
    return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_PREPARING', '기존 담당이 업무 맥락과 승인 범위를 정리해 후속 대화에 인계하고 있습니다.')
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    return wait('GROUP_DOCUMENT_INSTRUCTION_HANDOFF_STATUS_UNAVAILABLE', '인계 처리 상태를 확인하지 못했습니다. 기존 요청을 보존했으며 중복 생성·업무 전송은 하지 않습니다.')
  }
}

async function runGroupDocumentInstructionDispatch(instruction, user) {
    if (!machineAccessibleByUser(user, instruction.targetHomeMachineId || machineRegistry.mainMachineId)
      || instruction.strategy === 'resume' && !conversationAccessibleByUser(user, instruction.requestedConversationId)) {
      return updateGroupDocumentInstruction(instruction.id, { state: 'expired', reasonCode: 'AI_CONVERSATION_OWNER_DENIED',
        message: '대기 중 실행 머신 또는 대화 시작자 권한이 변경되어 지시를 전달하지 않았습니다.' })
    }
    if (instruction.rootHandoff && !instruction.rootHandoff.completedAt) return advanceRootConversationHandoff(instruction)
    const validation = await validateQueuedGroupDocumentInstruction(instruction)
    if (!validation.valid) return updateGroupDocumentInstruction(instruction.id, {
      state: 'expired', reasonCode: validation.reasonCode, message: validation.message,
    })
    const { parentMap, targetMap, targetCard } = validation
    if (!await targetReadyForGroupDocumentInstruction(instruction, targetCard)) {
      return updateGroupDocumentInstruction(instruction.id, {
        state: 'queued', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_TARGET_BUSY',
        message: '대상 문서 루트 AI가 현재 응답 중이거나 상태를 확인할 수 없어 지시 전문을 대기열에 보관했습니다. 유휴 상태가 되면 자동 전달합니다.',
      })
    }
    if (instruction.strategy === 'resume') {
      try {
        const conversation = await fetchAiConversationRuntime(instruction.requestedConversationId,
          aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === instruction.requestedConversationId))
        const modelId = conversation?.extra?.current_model_id || aiConversationLinkFromAionUiConversation(conversation)?.model?.id
          || aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === instruction.requestedConversationId)?.model?.id
        if (instruction.primaryPolicyModelId && !delegationRuntimeCandidateMatches(
          instruction.resumeRuntimePolicy ?? { modelId: instruction.primaryPolicyModelId }, modelId, conversation?.extra?.backend)) {
          return updateGroupDocumentInstruction(instruction.id, { state: 'expired', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_PRIMARY_MODEL_CHANGED',
            message: '대기 중 담당 대화의 모델이 변경되었습니다. 최신 모델과 위임 규칙으로 다시 요청해 주세요.' })
        }
        const contextHealth = await inspectAiConversationContextHealth(
          instruction.requestedConversationId,
          conversation,
          instruction.targetHomeMachineId,
          { excludeInstructionId: instruction.id },
          aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === instruction.requestedConversationId)?.model?.id,
        )
        if (contextHealth.assessmentId !== instruction.conversationAssessmentId) {
          return updateGroupDocumentInstruction(instruction.id, {
            state: 'expired',
            reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_ASSESSMENT_STALE',
            message: '대기 중 대상 문서 AI 대화가 변경되어 지시를 전달하지 않았습니다. 최신 대화 후보와 문맥 상태를 다시 확인하세요.',
            conversationContextHealth: contextHealth,
          })
        }
        // 요청 때 인정한 포화 예외는 같은 평가(assessmentId)에서만 다시 인정한다.
        const contextDecision = resolveAiConversationContextOverride(contextHealth, instruction.contextOverride ?? null)
        if (!contextDecision.allowed) {
          return updateGroupDocumentInstruction(instruction.id, {
            state: 'expired',
            reasonCode: groupDocumentInstructionContextReasonCode(contextDecision.code),
            message: contextDecision.message,
            conversationContextHealth: contextHealth,
          })
        }
      } catch (shutdownError) {
        throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
        return updateGroupDocumentInstruction(instruction.id, {
          state: 'queued',
          reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_ASSESSMENT_UNAVAILABLE',
          message: '대상 문서 AI 대화의 최신 문맥 상태를 확인하지 못해 지시 전달을 대기합니다.',
        })
      }
    }

    const selection = aiDelegationSelectionFromSource(instruction.pendingSelection)
    if (!selection) return updateGroupDocumentInstruction(instruction.id, {
      state: 'failed', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_SELECTION_INVALID',
      message: '대상 문서 루트 AI의 실행 환경을 복원할 수 없어 지시 전문을 전달하지 못했습니다.',
    })
    if (instruction.strategy === 'new' && isAiDelegationModelBlocked(selection.model.id)) return updateGroupDocumentInstruction(instruction.id, {
      state: 'expired', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_MODEL_BLOCKED',
      message: `공통 모델 정책에서 ${selection.model.id} 모델이 제한되어 대기 중인 지시를 전달하지 않았습니다. 허용 모델로 다시 요청하세요.`,
    })
    let runtimePolicyVerification
    try {
      runtimePolicyVerification = await ensureDelegationRuntimePolicy({ conversationId: instruction.requestedConversationId,
        policy: instruction.resumeRuntimePolicy, fetchOn: fetchAionUiOn, machineId: instruction.targetHomeMachineId, signal: runtimeLifecycle.signal })
      applyDelegationRuntimeSelection(selection, runtimePolicyVerification)
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      return updateGroupDocumentInstruction(instruction.id, { state: 'failed', reasonCode: error.code, message: error.message })
    }
    const { token: attributionToken, attribution } = issueDelegatedAttribution({
      mapId: targetMap.id,
      cardId: targetCard.id,
      conversationId: instruction.strategy === 'resume' ? instruction.requestedConversationId : null,
      selection,
      startedBy: instruction.startedBy ?? user.id,
      homeMachineId: instruction.targetHomeMachineId,
    })
    await persistAiAttributions()
    const deliveredInstruction = buildGroupDocumentInstruction({
      groupId: instruction.groupId,
      parentMapId: parentMap.id,
      targetMapId: targetMap.id,
      targetCardId: targetCard.id,
      targetRevision: instruction.targetRevision,
      groupProjectVersion: instruction.groupProjectVersion,
      instructionId: instruction.id,
      instructionType: instruction.instructionType,
      approvalScope: instruction.approvalScope,
      approvalEvidence: instruction.pendingApprovalEvidence,
      instruction: instruction.pendingInstruction,
      editorId: attribution.startedBy,
      attributionToken,
      parentConversationId: instruction.parentConversationId,
      replyTarget: instruction.replyTarget,
      documentCoordinatorInstruction: DOCUMENT_COORDINATOR_INSTRUCTION,
      sourceConversation: await resolveAiConversationSource(
        instruction.parentConversationId, instruction.parentHomeMachineId, instruction.targetHomeMachineId,
      ),
    })
    const operationId = groupDocumentInstructionOperationId(instruction.id)
    let dispatch
    try {
      dispatch = await fetchAionUiOn(instruction.targetHomeMachineId, '/api/internal/external-conversation-dispatches', {
        method: 'POST',
        timeoutMs: 30_000,
        body: {
          operationId,
          actorConversationId: instruction.parentConversationId,
          strategy: instruction.strategy,
          ...(instruction.strategy === 'resume'
            ? { targetConversationId: instruction.requestedConversationId }
            : { create: {
                agentId: selection.agent.id,
                title: await formatAiCardConversationTitle(targetMap, targetCard),
                modelId: selection.model.id,
                mode: selection.mode?.id ?? null,
                thoughtLevel: selection.thoughtLevel?.id ?? null,
                enabledSkillIds: selection.enabledSkillIds,
                disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds,
                mcpIds: selection.mcpIds,
                workspace: selection.workspace,
                ...(claudeAccountRequestId(selection.claudeAccountId) ? { claudeAccountId: claudeAccountRequestId(selection.claudeAccountId) } : {}),
              } }),
          instruction: deliveredInstruction,
        },
      })
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      try {
        dispatch = await fetchAionUiOn(instruction.targetHomeMachineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`)
      } catch (shutdownError) {
        throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
        // 요청이 도착하지 않았거나 대상 대화가 아직 바쁘면 아래에서 대기 또는 실패로 기록합니다.
      }
      if (!dispatch) {
        aiAttributions.delete(sessionTokenKey(attributionToken))
        await persistAiAttributions()
        if (error?.status === 409 || error?.status === 429) return updateGroupDocumentInstruction(instruction.id, {
          state: 'queued', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_TARGET_BUSY',
          message: '대상 문서 루트 AI가 현재 응답 중이어서 지시 전문을 대기열에 보관했습니다. 유휴 상태가 되면 자동 전달합니다.',
        })
        return updateGroupDocumentInstruction(instruction.id, {
          state: 'failed', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_DISPATCH_FAILED',
          message: 'AionUi에 그룹 문서 지시 전문을 전달하지 못했습니다.',
        })
      }
    }

    const targetConversationId = String(dispatch.conversationId ?? '').trim()
    if (!validAiConversationId(targetConversationId)) {
      aiAttributions.delete(sessionTokenKey(attributionToken))
      await persistAiAttributions()
      return updateGroupDocumentInstruction(instruction.id, {
        state: 'failed', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_INVALID',
        message: 'AionUi가 지시를 전달할 유효한 대상 대화 ID를 반환하지 않았습니다.',
      })
    }
    attribution.conversationId = targetConversationId
    if (instruction.strategy === 'new') {
      try {
        await protectAionUiConversationTitle(targetConversationId, await formatAiCardConversationTitle(targetMap, targetCard), instruction.targetHomeMachineId)
      } catch (error) {
        console.warn('[Group document instruction conversation title protection]', error)
      }
    }
    const linked = await linkGroupDocumentInstructionConversation({
      instruction, targetMap, targetCard, targetConversationId, selection, attribution, user, runtimePolicyVerification,
    })
    return updateGroupDocumentInstruction(instruction.id, {
      state: 'delivered',
      ...(runtimePolicyVerification ? { runtimePolicyVerification } : {}),
      reasonCode: linked.linkError ? 'GROUP_DOCUMENT_INSTRUCTION_DELIVERED_WITH_LINK_WARNING' : 'GROUP_DOCUMENT_INSTRUCTION_DELIVERED',
      message: linked.linkError
        ? `${linked.linkError} 지시 전문은 전달됐으며 연결 상태를 확인해 주세요.`
        : '그룹 문서 지시 전문을 대상 문서 루트 AI 대화에 전달했습니다. 전달 성공은 문서 업무 완료를 의미하지 않습니다.',
      targetConversationId,
      dispatchOperationId: operationId,
      dispatchState: dispatch.state ?? 'starting',
      turnId: dispatch.turnId ?? null,
      deliveredAt: new Date().toISOString(),
      mapVersion: linked.mapVersion,
      linkError: linked.linkError,
      instruction: instruction.pendingInstruction,
      approvalEvidence: instruction.pendingApprovalEvidence,
      pendingInstruction: null,
      pendingApprovalEvidence: null,
      pendingSelection: null,
    })
}

function dispatchGroupDocumentInstruction(instruction, user) {
  return groupDocumentInstructionActions.run(instruction.id, () => runGroupDocumentInstructionDispatch(instruction, user))
}

async function pollGroupDocumentInstructions() {
  if (groupDocumentInstructionPollRunning) return
  groupDocumentInstructionPollRunning = true
  try {
    for (const instruction of [...groupDocumentInstructions.values()]) {
      if (groupDocumentInstructionActions.has(instruction.id)) continue
      if (instruction.state === 'queued') {
        const user = users.find((candidate) => candidate.id === instruction.startedBy) ?? users[0]
        if (user) await dispatchGroupDocumentInstruction(instruction, user)
        continue
      }
      if (instruction.state !== 'delivered' || !instruction.dispatchOperationId) continue
      try {
        const status = await fetchAionUiOn(instruction.targetHomeMachineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(instruction.dispatchOperationId)}`)
        if (['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(status.state)) {
          await updateGroupDocumentInstruction(instruction.id, {
            dispatchState: status.state,
            turnId: status.turnId ?? instruction.turnId ?? null,
          })
          continue
        }
        if (status.state === 'completed') {
          // 서버는 지시를 받은 첫 응답 턴만 캡처하고 총괄 대화를 재개하지 않는다. 이후 턴의
          // 완료 보고는 문서 AI가 지시 전문의 회신 방법(session-message)으로 직접 보낸다.
          const capture = await latestAssistantResultCapture(instruction.targetConversationId, { fullPath: 'transcript' })
          const response = capture?.snapshot ?? ''
          await updateGroupDocumentInstruction(instruction.id, {
            state: 'replied',
            reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_REPLIED',
            message: response
              ? '대상 문서 루트 AI가 지시 전문에 응답했습니다. 응답과 실제 카드·하위 위임 결과를 함께 검수하세요.'
              : '대상 문서 루트 AI의 지시 응답이 끝났지만 응답 원문을 캡처하지 못했습니다. 대상 대화와 실제 카드를 확인하세요.',
            dispatchState: 'completed',
            turnId: status.turnId ?? instruction.turnId ?? null,
            response,
            responseHash: response ? createHash('sha256').update(response).digest('hex') : null,
            responseCapture: capture?.capture ?? null,
            repliedAt: new Date().toISOString(),
          })
          continue
        }
        await updateGroupDocumentInstruction(instruction.id, {
          state: 'failed',
          reasonCode: status.state === 'recovery_required'
            ? 'GROUP_DOCUMENT_INSTRUCTION_INTERRUPTED'
            : 'GROUP_DOCUMENT_INSTRUCTION_EXECUTION_FAILED',
          message: status.state === 'recovery_required'
            ? 'AionCore 재시작으로 문서 AI의 지시 응답이 중단됐습니다. 대상 대화를 확인한 뒤 새 지시가 필요한지 판단하세요.'
            : status.errorMessage ?? '대상 문서 루트 AI가 지시 전문에 응답하지 못했습니다.',
          dispatchState: status.state ?? 'failed',
          turnId: status.turnId ?? instruction.turnId ?? null,
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        if (error?.status !== 404) continue
        await updateGroupDocumentInstruction(instruction.id, {
          state: 'failed',
          reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_STATUS_LOST',
          message: 'AionUi가 전달된 지시의 응답 상태를 더 이상 보유하지 않습니다. 같은 지시를 자동 재실행하지 않았습니다.',
        })
      }
    }
  } finally {
    groupDocumentInstructionPollRunning = false
  }
}

function delegationRecoveryInstruction(delegation, instruction, recovery = null, conversationDisplayLabel = delegation.targetConversationId) {
  const inspection = delegation.coordinationOnly
    ? `${DOCUMENT_COORDINATOR_INSTRUCTION}\n\n먼저 그룹 기준, 현재 문서의 실행 계약, 하위 위임 상태와 최근 대화·카드 결과를 대조하세요. 이 조정 업무에는 worker가 배정되지 않으므로 작업공간을 임의로 점유하거나 새 lease를 만들지 마세요.`
    : '먼저 `.ai-session.json`, 현재 브랜치, Git 변경과 최근 대화·카드 결과를 서로 대조하세요. 다른 작업공간으로 이동하거나 새 lease를 만들지 마세요.'
  const externalLimitRecovery = ['usage-limit', 'rate-limit', 'model-capacity'].includes(recovery?.failureCategory)
  const userStopRecovery = recovery?.failureCategory === 'user-stop'
  const resultCorrection = recovery?.failureCategory === 'integration-result-correction'
  const interruptedRecovery = recovery?.failureCategory === 'upstream-interrupted'
  const databaseRecovery = recovery?.failureCategory === 'dispatch-database-transient'
  const title = resultCorrection ? '통합 대기 결과 정정'
    : databaseRecovery ? '실행 전 DB 접수 오류 후 위임 복구'
    : interruptedRecovery ? 'AI 연결 중단 후 위임 복구'
    : recovery?.failureCategory === 'model-capacity'
    ? '모델 실행 용량 확보 후 위임 복구'
    : externalLimitRecovery ? '외부 사용량 제한 해제 후 위임 복구'
      : userStopRecovery ? '사용자 중지 후 위임 재개' : '재시작 후 위임 복구'
  const reason = resultCorrection ? '사용자가 기존 담당자에게 통합 대기 결과의 정정을 명시적으로 요청했습니다.'
    : interruptedRecovery ? '이전 AI 실행은 응답 스트림 연결 중단으로 실패했고, 사용자가 보존된 같은 대화와 작업공간에서 미완료 작업의 재개를 승인했습니다.'
    : externalLimitRecovery
    ? `이전 실행은 ${recovery.failureCategory === 'rate-limit' ? '요청 한도' : recovery.failureCategory === 'model-capacity' ? '선택 모델의 실행 용량 부족' : '사용량 한도'}로 중단됐고, 사용자가 원인 해소를 확인한 뒤 같은 대화와 작업공간의 재개를 요청했습니다.`
    : userStopRecovery ? '사용자가 중지했던 기존 위임을 같은 대화에서 다시 이어가도록 요청했습니다.'
      : 'AionCore 또는 MindNProgress 재시작으로 이전 실행의 메모리 상태가 끊겼습니다.'
  const workspaceLease = delegation.workspaceLease
  const workspaceSummary = delegation.coordinationOnly
    ? '- 현재 작업공간 배정: 문서 조정 전용 · worker 배정 없음'
    : workspaceLease
      ? `- 현재 workspaceId: \`${workspaceLease.workspaceId ?? '미확인'}\`
- 현재 jobId: \`${workspaceLease.jobId ?? '미확인'}\`
- 현재 leaseId: \`${workspaceLease.leaseId ?? '미확인'}\`
- 현재 projectRoot: \`${workspaceLease.projectRoot ?? '미확인'}\`
- 현재 branch: \`${workspaceLease.branch ?? '미확인'}\`
- 현재 baseCommit: \`${workspaceLease.baseCommit ?? '미확인'}\``
      : '- 현재 작업공간 배정: 기존 대화 작업공간 · 등록된 worker lease 없음'
  const workspaceRecoveryRule = delegation.coordinationOnly
    ? ''
    : '\n복구 작업에서도 이번 전문의 `# 할당된 작업공간`에 기재된 현재 배정만 사용하세요. 대화 기록에 남은 이전 경로·브랜치·lease를 복구 후보로 사용하지 마세요.'
  return `# ${title}

${reason} 원래 지시를 처음부터 반복하지 말고, 아래 복구 확인 절차에 따라 미완료 부분만 이어서 수행하세요.

- 위임 ID: ${delegation.id}
- 대상 카드: ${delegation.targetCardLabel} (${delegation.targetCardId})
- 대상 대화: ${conversationDisplayLabel}
${workspaceSummary}

${inspection}${workspaceRecoveryRule}
현재 상태와 아래 복구 지시를 대조하고 원래 맡긴 범위의 미완료 작업만 이어가세요. 범위를 벗어난 변경이 필요하면 상위 AI에 보고하세요. 분석·제안 위임의 복구는 계속 분석·제안만 허용됩니다.
이미 완료된 변경이나 외부 처리는 중복 실행하지 말고 검증과 결과 보고만 하세요.

# 복구 후 수행 지시

${instruction.trim()}`
}

function delegationPublicView(delegation, includeResult = false, { includeFullResult = false } = {}) {
  const publicDelegation = { ...delegation }
  if (publicDelegation.integrationRecoveryRequest) publicDelegation.integrationRecoveryRequest = integrationRecoveryPublicView(publicDelegation.integrationRecoveryRequest)
  delete publicDelegation.instructionHash
  delete publicDelegation.recoveryInstructionHash
  delete publicDelegation.requestSignature
  delete publicDelegation.pendingInstruction
  delete publicDelegation.pendingSelection
  delete publicDelegation.pendingWorkspaceHint
  delete publicDelegation.childResultSnapshot
  delete publicDelegation.childResultFull
  if (publicDelegation.pendingRecovery?.dispatchBody) {
    const { dispatchBody: _dispatchBody, ...metadata } = publicDelegation.pendingRecovery
    publicDelegation.pendingRecovery = metadata
  }
  if (publicDelegation.reportArchive) {
    const { content: _content, ...metadata } = publicDelegation.reportArchive
    publicDelegation.reportArchive = metadata
  }
  publicDelegation.reportArchived = aiDelegationReportArchived(delegation)
  publicDelegation.reportArchivePending = aiDelegationReportArchivePending(delegation)
  const recovery = aiDelegationRecoveryAvailability(delegation)
  if (recovery?.recoveryAvailable) {
    const competing = activeAiDelegationsForConversation(aiDelegations.values(), { mapId: delegation.mapId,
      targetCardId: delegation.targetCardId, targetConversationId: delegation.targetConversationId, excludeId: delegation.id })
    if (competing.length) Object.assign(recovery, { recoveryAvailable: false,
      blockedReasonCode: 'AI_DELEGATION_ALREADY_ACTIVE', blockedByDelegationId: competing[0].id,
      message: '같은 카드·대화의 다른 위임이 진행 중이므로 기존 작업을 재개하거나 통합할 수 없습니다. 현재 위임의 종료를 기다리거나, 불필요한 과거 작업은 결과를 보존하고 반환하세요.' })
  }
  if (recovery) publicDelegation.recovery = recovery
  const closure = aiDelegationClosureAvailability(delegation)
  if (closure) publicDelegation.closure = closure
  publicDelegation.displayState = aiDelegationDisplayState(delegation)
  Object.assign(publicDelegation, aiDelegationStateReason(delegation))
  publicDelegation.workCompleted = aiDelegationSucceeded(delegation)
  publicDelegation.reportStatus = aiDelegationReportStatus(delegation)
  publicDelegation.reportPending = !aiDelegationIsTerminal(delegation)
    && (aiDelegationSucceeded(delegation) || isAiDelegationStartupFailure(delegation)) && publicDelegation.reportStatus !== 'received'
  const result = aiDelegationReportResult(delegation)
  publicDelegation.resultAvailability = result.availability
  if (result.availability === 'captured') {
    // resultHash와 acknowledgeResultHash는 result 문자열(절단 표시 포함) 기준이다.
    publicDelegation.resultHashBasis = AI_DELEGATION_RESULT_HASH_BASIS
    publicDelegation.resultTruncated = result.capture?.truncated === true
    publicDelegation.resultOriginalLength = result.capture?.originalLength ?? result.text.length
    publicDelegation.resultMessageType = result.capture?.messageType ?? null
    publicDelegation.resultSplitSuspected = result.capture?.splitSuspected === true
  }
  if (includeResult === true) {
    publicDelegation.result = result.text
    publicDelegation.resultHash = result.hash
    publicDelegation.resultTurnId = result.turnId
    const full = result.availability === 'captured' ? aiDelegationFullResult(delegation) : null
    publicDelegation.resultFullAvailable = Boolean(full)
    if (full && includeFullResult === true) {
      publicDelegation.resultFull = full.text
      publicDelegation.resultFullHash = full.hash
      publicDelegation.resultFullTruncated = full.truncated
    }
  }
  return publicDelegation
}

async function loadGroupDocumentInstructions() {
  const storedInstructions = await readStoredArray(groupDocumentInstructionsFile)
  let rejectedCount = 0
  for (const instruction of storedInstructions) {
    if (!isValidGroupDocumentInstructionId(instruction?.id)
      || !isValidMapId(instruction?.parentMapId)
      || !isValidMapId(instruction?.targetMapId)
      || typeof instruction?.parentCardId !== 'string'
      || typeof instruction?.targetCardId !== 'string'
      || typeof instruction?.parentConversationId !== 'string'
      || !['queued', 'delivered', 'replied', 'failed', 'cancelled', 'expired'].includes(instruction?.state)) {
      rejectedCount += 1
      continue
    }
    groupDocumentInstructions.set(instruction.id, instruction)
  }
  if (rejectedCount > 0) {
    console.warn(`[Group document instruction storage] ${rejectedCount}개 항목을 무시했으며 원본 파일은 덮어쓰지 않았습니다.`)
  }
}

// aa18a00의 속성 순서 의존 해시를 이력 증거가 있는 경우에만 갱신한다. 원격 호출·대화 생성은 하지 않는다.
async function upgradeStoredRootHandoffHashes() {
  for (const instruction of [...groupDocumentInstructions.values()]) {
    const handoff = instruction.rootHandoff
    const failedByRevision = instruction.state === 'failed' && instruction.reasonCode === 'GROUP_DOCUMENT_INSTRUCTION_HANDOFF_REVISION_CHANGED'
    if (!handoff || (handoff.documentHashVersion ?? 1) !== 1 || handoff.completedAt
      || !(instruction.state === 'queued' || failedByRevision) || !instruction.pendingInstruction || !instruction.pendingSelection) continue
    try {
      const { parentMap, targetMap, parentCard, targetCard } = await groupDocumentInstructionMaps(instruction)
      if (!parentMap || parentMap.trashedAt || parentMap.archivedAt || !targetMap || targetMap.trashedAt || targetMap.archivedAt
        || !parentCard || !targetCard || parentMap.version !== instruction.sourceRevision
        || primaryAiConversationIdFromData(targetCard.data) !== handoff.predecessorConversationId) continue
      documentReconstruction.assertWritable(targetMap.id)
      const groupId = await groupProjects.authorizeDocumentInstruction(parentMap, parentCard.id, targetMap, targetCard.id)
      if (groupId !== instruction.groupId || (await groupProjects.context(groupId)).project.version !== instruction.groupProjectVersion) continue
      // 이후 요청이나 사람의 담당 변경을 이전 요청의 복구로 되돌리지 않는다.
      if ([...groupDocumentInstructions.values()].some((item) => item.id !== instruction.id
        && item.targetMapId === instruction.targetMapId && item.targetCardId === instruction.targetCardId
        && item.createdAt >= instruction.createdAt)) continue
      const start = [...cardConversationStartRecords.values()].find((item) => item.policyInstructionId === instruction.id
        && item.requestId === handoff.requestId && item.mapId === targetMap.id && item.cardId === targetCard.id
        && item.predecessorConversationId === handoff.predecessorConversationId)
      if (failedByRevision && (!start?.conversationId || !start.acceptanceRequired || !start.acceptedAt
        || start.acceptedByConversationId !== start.conversationId || start.linkedAt || start.state !== 'recovery-required'
        || start.reasonCode !== 'CARD_CONVERSATION_START_POLICY_CHANGED')) continue
      let upgraded = upgradeRootHandoffHash(instruction, { map: targetMap }, targetMap)
      if (!upgraded) {
        const directory = revisionDirectoryForMap(targetMap.id)
        let entries
        try { entries = await readdir(directory, { withFileTypes: true }) }
        catch (error) { if (error.code === 'ENOENT') continue; throw error }
        // 인계 접수 이후의 가까운 이력만 본다. 이력을 전수 스캔하거나 증거 없이 기준을 바꾸지 않는다.
        const candidates = selectRevisionFiles(entries.filter((entry) => entry.isFile()).map((entry) => entry.name), isValidRevisionId)
          .map((file) => ({ ...file, time: revisionIdTime(file.id) ?? 0 }))
          .filter((file) => file.time >= Date.parse(instruction.createdAt) - 1000).sort(compareRevisionsNewestFirst).slice(0, 64)
        for (const file of candidates) {
          const revision = await readRevisionFile(directory, file.name).catch(() => null)
          if (revision?.mapId !== targetMap.id || !isValidMap(revision.map)) continue
          upgraded = upgradeRootHandoffHash(instruction, { map: revision.map, revisionId: revision.id }, targetMap)
          if (upgraded) break
        }
      }
      if (!upgraded) continue
      await withAiResources([parentMap.id, targetMap.id], () => updateGroupDocumentInstruction(instruction.id, {
        rootHandoff: upgraded,
        ...(failedByRevision ? { state: 'queued', reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_HANDOFF_HASH_RECOVERED',
          message: '인계 전 이력과 현재 문서의 내용 일치를 확인했습니다. 기존 후속 대화와 인수 기록으로 인계를 재개합니다.' } : {}),
      }))
      console.info('[Root handoff hash upgrade]', JSON.stringify({ instructionId: instruction.id,
        conversationId: start?.conversationId ?? null, requeued: failedByRevision, baselineRevisionId: upgraded.hashUpgrade.baselineRevisionId }))
    } catch (error) {
      console.warn('[Root handoff hash upgrade]', JSON.stringify({ instructionId: instruction.id, reason: error.code ?? 'verification-failed' }))
    }
  }
}

async function sendAiDelegationResponse(response, statusCode, reasonCode, message, payload = {}) {
  const context = aiDelegationRequestContexts.get(response)
  // 접수한 위임에는 서버가 적용한 위임 규칙을 함께 알린다. AI 대화에 규칙을 따로 전달하지 않기 위해서다.
  if (statusCode < 400 && context?.aiPolicy && !Object.hasOwn(payload, 'aiPolicy')) payload = { ...payload, aiPolicy: context.aiPolicy }
  // 새 대화를 만든 머신의 결정 근거(requested·requester-machine·editor-default 등)도 알린다.
  if (statusCode < 400 && context?.targetMachineSource && !Object.hasOwn(payload, 'targetMachineSource')) {
    payload = { ...payload, targetHomeMachineId: context.targetHomeMachineId, targetMachineSource: context.targetMachineSource }
  }
  if (statusCode >= 400) message = safeDelegationFailureMessage(message, context?.instruction)
  if (statusCode >= 400 && context) {
    console.warn('[AI delegation request failure]', JSON.stringify({ requestId: context.requestId,
      delegationId: context.delegationId, mapId: context.mapId, parentMapId: context.parentMapId,
      parentCardId: context.parentCardId, targetCardId: context.targetCardId,
      parentHomeMachineId: context.parentHomeMachineId, targetHomeMachineId: context.targetHomeMachineId,
      status: statusCode, reasonCode }))
  }
  if (statusCode >= 400 && context && !aiDelegations.has(context.delegationId) && !aiRequestReceipts.has(context.delegationId)) {
    try {
      const failure = await aiDelegationRequestFailures.record(context, { status: statusCode, reasonCode, message })
      if (failure) {
        payload = { ...payload, requestFailure: failure }
        broadcastEvent({ type: 'ai-delegation-request-failed', requestFailure: failure })
      }
    } catch {
      console.warn('[AI delegation request failure storage]', JSON.stringify({ requestId: context.requestId, reasonCode: 'REQUEST_FAILURE_STORAGE_FAILED' }))
      payload = { ...payload, requestFailureRecorded: false }
    }
  }
  return sendJson(
    response,
    statusCode,
    aiDelegationResponseBody(statusCode, reasonCode, message, payload),
  )
}

function delegationTargetMachineId(delegation) {
  return normalizeMachineId(delegation?.targetHomeMachineId)
    || conversationHomeMachineId(delegation?.targetConversationId)
}

function delegationParentMachineId(delegation) {
  return normalizeMachineId(delegation?.parentHomeMachineId)
    || conversationHomeMachineId(delegation?.parentConversationId)
}

async function resolveAiDelegationWorkspacePool({ selection, targetCard, parentAttribution, requested, machineId, workspacePoolId }) {
  if (workspacePoolId) return { known: true, expectsWorkspacePool: true,
    workspaceHint: workspacePoolManager.resolvePoolHint({ machineId, poolId: workspacePoolId }) }
  const selectedWorkspace = String(selection?.workspace ?? '').trim()
  if (selectedWorkspace) return { known: true, workspaceHint: selectedWorkspace,
    expectsWorkspacePool: Boolean(workspacePoolManager.poolForWorkspace(selectedWorkspace, machineId)) }
  const candidates = [
    selection?.workspace,
    requested?.workspace,
    ...aiConversationLinksFromData(targetCard?.data).map((link) => link.workspace),
    parentAttribution?.selection?.workspace,
    parentAttribution?.workspace,
  ].map((candidate) => String(candidate ?? '').trim()).filter(Boolean)
  const directHint = candidates.find((candidate) => workspacePoolManager.poolForWorkspace(candidate)) ?? null
  if (directHint) return { known: true, workspaceHint: directHint, expectsWorkspacePool: true }

  const parentConversationId = String(parentAttribution?.conversationId ?? '').trim()
  if (validAiConversationId(parentConversationId)) {
    try {
      const conversation = await fetchAiConversationRuntime(parentConversationId)
      const liveWorkspace = aiConversationLinkFromAionUiConversation(conversation)?.workspace ?? null
      if (liveWorkspace) {
        const pool = workspacePoolManager.poolForWorkspace(liveWorkspace)
        rememberAiConversationOrigin({
          ...(aiConversationOrigins.get(parentConversationId) ?? {}),
          conversationId: parentConversationId,
          mapId: parentAttribution.mapId,
          cardId: parentAttribution.cardId,
          startedBy: parentAttribution.startedBy,
          linkedAt: aiConversationOrigins.get(parentConversationId)?.linkedAt ?? new Date().toISOString(),
          workspace: liveWorkspace,
          workspacePoolId: pool?.poolId ?? null,
        })
        await persistAiConversationOrigins()
        if (pool) return { known: true, workspaceHint: liveWorkspace, expectsWorkspacePool: true }
        return { known: true, workspaceHint: null, expectsWorkspacePool: false }
      }
    } catch (shutdownError) {
      throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
      // 명시적으로 저장된 workspace 후보가 있으면 해당 경로를 기준으로 비-pool 여부를 판단합니다.
    }
  }

  if (candidates.length > 0 || workspacePoolManager.publicSnapshot().available !== true) {
    return { known: true, workspaceHint: null, expectsWorkspacePool: false }
  }
  return { known: false, workspaceHint: null, expectsWorkspacePool: false }
}

function aiDelegationDispatchError(message, status = 503, code = 'AI_DELEGATION_DISPATCH_FAILED') {
  const error = new Error(message)
  error.status = status
  error.code = code
  return error
}

function aiDelegationWorkspaceLeaseError(message, expected, actual) {
  const error = aiDelegationDispatchError(message, 409, 'AI_WORKSPACE_LEASE_MISMATCH')
  error.details = {
    expectedLeaseId: expected?.leaseId ?? null,
    expectedWorkspaceId: expected?.workspaceId ?? null,
    actualLeaseId: actual?.leaseId ?? null,
    actualWorkspaceId: actual?.workspaceId ?? null,
    mismatchedFields: ['workspaceId', 'jobId', 'leaseId', 'projectRoot', 'branch'].filter((key) => {
      if (key === 'branch') return Boolean(expected?.branch && Object.hasOwn(actual ?? {}, key) && expected[key] !== actual[key])
      if (typeof expected?.[key] !== 'string' || !expected[key].trim() || typeof actual?.[key] !== 'string' || !actual[key].trim()) return true
      if (key === 'projectRoot') return !sameExecutionWorkspace(expected[key], actual[key])
      return expected[key] !== actual[key]
    }),
  }
  return error
}

async function updateAiDelegation(id, updates) {
  return withResources([resourceForFile(aiDelegationsFile)], () => storageChanges.run(async () => {
  const current = aiDelegations.get(id)
  if (!current) return null
  const changed = Object.entries(updates).some(([key, value]) => JSON.stringify(current[key]) !== JSON.stringify(value))
  if (!changed) return current
  const next = { ...current, ...updates, updatedAt: new Date().toISOString() }
  storageChanges.onRollback(() => aiDelegations.set(id, current))
  aiDelegations.set(id, next)
  await persistAiDelegations()
  broadcastAiDelegationChange(next)
  return next
  }))
}

async function restoreAiDelegationResumeReservation(delegation, error) {
  if (!delegation || aiDelegations.get(delegation.id)?.state !== 'resuming') return
  await updateAiDelegation(delegation.id, {
    state: 'waiting-child-resume',
    resumingByDelegationId: null,
    resumeError: error?.message ?? String(error ?? 'AI 위임 재개를 완료하지 못했습니다.'),
  })
}

// 실행이 확인된 뒤에만 담당을 저장한다. 생성·전송 중 사람이 바꾼 담당은 덮어쓰지 않는다.
async function linkAiDelegationConversation({ map, targetCard, targetConversationId, strategy, selection,
  targetHomeMachineId, workspaceLease, instruction, user, primarySelection = null, runtimePolicyVerification = null, startedBy = user.id, startedAt = new Date().toISOString() }) {
  if (strategy !== 'new' && !primarySelection && !runtimePolicyVerification) return { updatedMap: map, linkError: null }
  try {
    return await withDocument(map.id, async () => {
      documentReconstruction.assertWritable(map.id)
      const current = await readMap(map.id)
      const card = current?.nodes.find((node) => node.id === targetCard.id)
      if (!card || current.trashedAt || current.archivedAt || card.data.reference) throw new Error('대상 원본 카드를 변경할 수 없습니다.')
      const currentPrimary = primaryAiConversationIdFromData(card.data)
      const changed = primarySelection && ![primarySelection.expectedConversationId, targetConversationId].includes(currentPrimary)
      const previous = aiConversationLinksFromData(card.data).find((link) => link.conversationId === targetConversationId)
      if (strategy === 'resume' && !previous) throw new Error('담당 후보와 카드의 연결이 사라졌습니다.')
      const workspaceChanged = Boolean(workspaceLease && (previous?.workspace !== workspaceLease.projectRoot
        || previous?.workspacePoolId !== workspaceLease.poolId))
      const link = strategy === 'resume' ? { ...previous,
        ...(workspaceLease ? { workspace: workspaceLease.projectRoot, workspacePoolId: workspaceLease.poolId } : {}),
        ...(runtimePolicyVerification ? { model: selection.model, thoughtLevel: selection.thoughtLevel } : {}) } : normalizeAiConversationLink({
        conversationId: targetConversationId, homeMachineId: targetHomeMachineId,
        agent: selection.agent, model: selection.model, providerId: selection.providerId,
        mode: selection.mode, thoughtLevel: selection.thoughtLevel,
        skills: selection.enabledSkillIds.map((id) => ({ id, label: id })),
        mcpServers: selection.mcpIds.map((id) => ({ id, label: id })), workspace: selection.workspace,
        claudeAccountId: selection.claudeAccountId, workspacePoolId: workspaceLease?.poolId ?? null,
        requestPreview: instruction, startedBy: { id: startedBy, label: users.find((candidate) => candidate.id === startedBy)?.name ?? startedBy }, startedAt, linkedAt: startedAt,
      })
      const linkError = changed ? '위임 전송 중 담당이 변경되어 기존 선택을 유지했습니다. 실행 대화와 담당을 확인해 주세요.' : null
      if (strategy === 'resume' && !workspaceChanged && (changed || currentPrimary === targetConversationId)
        && (!runtimePolicyVerification || (previous.model?.id === selection.model?.id
          && previous.thoughtLevel?.id === selection.thoughtLevel?.id))) return { updatedMap: current, linkError }
      const updatedMap = await saveMap(map.id, {
        nodes: current.nodes.map((node) => node.id === card.id ? { ...node,
          data: withAiConversationLink(node.data, link, { makePrimary: Boolean(primarySelection && !changed), makeCurrent: strategy === 'new' }),
        } : node), edges: current.edges,
      }, user, current.title, current.color, 'content', { expectedVersion: current.version })
      broadcastEvent({ type: 'ai-conversation-linked', mapId: map.id, nodeId: card.id,
        conversationId: targetConversationId, conversation: link, sourceClientId: null,
        updatedAt: updatedMap.updatedAt, updatedBy: publicUser(user) })
      return { updatedMap, linkError }
    })
  } catch (error) {
    console.warn('[AI delegation conversation link]', error)
    return { updatedMap: map, linkError: '위임 실행은 시작됐지만 카드 연결·담당을 저장하지 못했습니다.' }
  }
}

// dispatch 전송 전에 끝난 위임의 작업공간을 정리한다. 원격 lease는 실행 흔적이 없을 때만 반환하고 나머지는 기존처럼 격리한다.
// 서버 종료 중에는 새 원격 명령을 시작하지 않는다. 반환 결과는 실패 기록에 남기도록 오류에 붙인다.
async function cancelWorkspaceBeforeDispatch(leaseId, error) {
  const reason = error?.message ?? String(error)
  if (runtimeLifecycle.signal.aborted) return workspacePoolManager.cancel(leaseId, reason)
  const workspaceResult = await workspacePoolManager.cancelBeforeDispatch(leaseId, reason)
  if (workspaceResult?.releaseKind === UNSTARTED_RELEASE && workspaceResult.status === 'cancelled'
    && error && typeof error === 'object') error.workspaceResult = workspaceResult
  return workspaceResult
}

async function dispatchPreparedAiDelegation({
  queuedDelegation = null,
  id,
  requestSignature,
  map,
  parentCard,
  targetCard,
  parentAttribution,
  targetConversationId: requestedConversationId,
  strategy,
  decisionReason,
  sourceRevision,
  instruction,
  selection,
  workspaceLease,
  resumedDelegation,
  user,
  expectsWorkspacePool = false,
  parentHomeMachineId = conversationHomeMachineId(parentAttribution?.conversationId),
  targetHomeMachineId = machineRegistry.mainMachineId,
}) {
  if (!machineAccessibleByUser(user, targetHomeMachineId)) throw conversationConnectionError('실행 머신 사용 권한이 해제되었습니다.', 403, 'AI_MACHINE_ACCESS_DENIED')
  if (strategy === 'resume') assertConversationOwner(user, requestedConversationId)
  if (queuedDelegation?.primarySelection) {
    const current = await readMap(map.id)
    const card = current?.nodes.find((node) => node.id === targetCard.id)
    try {
      if (!card || current.trashedAt) throw aiDelegationDispatchError('대기 중 대상 카드가 변경되었습니다.', 409, 'AI_DELEGATION_PRIMARY_CHANGED')
      assertAiDelegationPrimaryUnchanged(card.data, queuedDelegation.primarySelection)
    } catch (error) {
      if (workspaceLease && !resumedDelegation) await cancelWorkspaceBeforeDispatch(workspaceLease.leaseId, error)
      throw error
    }
  }
  if (strategy === 'new' && isAiDelegationModelBlocked(selection?.model?.id)) {
    throw aiDelegationDispatchError('공통 모델 정책에서 선택한 모델이 제한되어 대기 중인 위임을 전달하지 않았습니다. 허용 모델로 다시 요청하세요.', 409, 'AI_DELEGATION_MODEL_BLOCKED')
  }
  if (!await aionCoreSupportsExplicitCompletionAfterInterruption(targetHomeMachineId)) {
    throw aiDelegationDispatchError(
      '현재 AionCore가 중단 후 명시적 완료 신호를 지원하지 않습니다. AionCore를 최신 빌드로 재기동해 주세요.',
      503,
      'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE',
    )
  }
  if (expectsWorkspacePool && !workspaceLease) {
    throw aiDelegationDispatchError(
      '등록된 AI 작업공간 풀의 lease 없이 작업을 시작할 수 없습니다.',
      503,
      'AI_WORKSPACE_LEASE_REQUIRED',
    )
  }

  // 재사용 대화의 중복 점유는 AionCore에 실행을 요청하기 전에 확인한다.
  if (strategy === 'resume' && workspaceLease) {
    try {
      workspaceLease = await workspacePoolManager.bindConversation(workspaceLease.leaseId, requestedConversationId) ?? workspaceLease
    } catch (error) {
      await workspacePoolManager.quarantine(workspaceLease.leaseId, `실행 전 대화 연결 검증 실패: ${error.message}`)
      throw aiDelegationDispatchError('기존 작업공간 점유가 충돌하여 위임을 실행하지 않았습니다.', 409, 'AI_WORKSPACE_CONVERSATION_CONFLICT')
    }
  }

  let runtimePolicyVerification
  try {
    runtimePolicyVerification = await ensureDelegationRuntimePolicy({ conversationId: requestedConversationId,
      policy: strategy === 'resume' && !resumedDelegation ? queuedDelegation?.resumeRuntimePolicy : null,
      fetchOn: fetchAionUiOn, machineId: targetHomeMachineId, signal: runtimeLifecycle.signal })
    applyDelegationRuntimeSelection(selection, runtimePolicyVerification)
  } catch (error) {
    if (workspaceLease && !resumedDelegation) await cancelWorkspaceBeforeDispatch(workspaceLease.leaseId, error)
    throw error
  }
  let targetConversationId = requestedConversationId
  let reservedDelegation = resumedDelegation
  if (reservedDelegation && aiDelegations.get(reservedDelegation.id)?.state !== 'resuming') {
    reservedDelegation = await updateAiDelegation(reservedDelegation.id, {
      state: 'resuming',
      resumingByDelegationId: id,
      resumeRequestedAt: new Date().toISOString(),
    })
  }

  const { token: attributionToken, attribution } = issueDelegatedAttribution({
    mapId: map.id,
    cardId: targetCard.id,
    conversationId: strategy === 'resume' ? targetConversationId : null,
    selection,
    startedBy: parentAttribution.startedBy ?? user.id,
    homeMachineId: targetHomeMachineId,
  })
  await persistAiAttributions()
  const delegatedInstruction = buildDelegatedInstruction({
    mapId: map.id,
    cardId: targetCard.id,
    editorId: parentAttribution.startedBy ?? user.id,
    attributionToken,
    instruction,
    workspaceLease,
    sourceConversation: await resolveAiConversationSource(parentAttribution.conversationId, parentHomeMachineId, targetHomeMachineId),
    machineChange: queuedDelegation?.primarySelection?.machineChange ?? null,
  })
  const delegatedConversationTitle = strategy === 'new'
    ? await formatAiCardConversationTitle(map, targetCard)
    : null

  let dispatch
  try {
    dispatch = await fetchAionUiOn(targetHomeMachineId, '/api/internal/external-conversation-dispatches', {
      method: 'POST',
      timeoutMs: 30_000,
      body: {
        operationId: id,
        actorConversationId: parentAttribution.conversationId,
        strategy,
        explicitCompletionAfterInterruption: true,
        ...(workspaceLease ? { workspaceLease } : {}),
        ...(strategy === 'resume' ? { targetConversationId } : {
          create: {
            agentId: selection.agent.id,
            title: delegatedConversationTitle,
            modelId: selection.model.id,
            mode: selection.mode?.id ?? null,
            thoughtLevel: selection.thoughtLevel?.id ?? null,
            enabledSkillIds: selection.enabledSkillIds,
            disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds,
            mcpIds: selection.mcpIds,
            workspace: selection.workspace,
            ...(claudeAccountRequestId(selection.claudeAccountId) ? { claudeAccountId: claudeAccountRequestId(selection.claudeAccountId) } : {}),
          },
        }),
        instruction: delegatedInstruction,
      },
    })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    dispatch = await retryDispatchStatus(() => fetchAionUiOn(targetHomeMachineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(id)}`), runtimeLifecycle.signal)
    if (!dispatch) {
      aiAttributions.delete(sessionTokenKey(attributionToken))
      const definitelyRejected = Number.isInteger(error?.status)
        && error.status >= 400 && error.status < 500 && error.status !== 409 && error.status !== 429
      await restoreAiDelegationResumeReservation(reservedDelegation, error)
      await Promise.all([
        persistAiAttributions(),
        workspaceLease && !reservedDelegation
          ? (definitelyRejected
              ? workspacePoolManager.cancel(workspaceLease.leaseId, 'AionCore가 위임 요청을 실행 전에 거부했습니다.')
              : workspacePoolManager.quarantine(workspaceLease.leaseId, 'AionUi 위임 요청의 실행 여부를 확인하지 못했습니다.'))
          : Promise.resolve(),
      ])
      throw aiDelegationDispatchError(
        error?.status === 409
          ? '대상 AI 대화가 이미 작업 중이거나 같은 위임 요청이 준비 중입니다.'
          : 'AionUi에 AI 작업을 위임하지 못했습니다.',
        error?.status === 409 ? 409 : 503,
      )
    }
  }

  if (!aiDelegationWorkspaceLeaseMatches(workspaceLease, dispatch?.workspaceLease ?? null)) {
    aiAttributions.delete(sessionTokenKey(attributionToken))
    await restoreAiDelegationResumeReservation(reservedDelegation, 'AionCore의 작업공간 lease가 요청과 일치하지 않습니다.')
    await Promise.all([
      persistAiAttributions(),
      workspaceLease && !reservedDelegation
        ? workspacePoolManager.quarantine(
            workspaceLease.leaseId,
            'AionCore가 보고한 작업공간 lease와 MindNProgress 요청이 일치하지 않습니다.',
          )
        : Promise.resolve(),
    ])
    throw aiDelegationWorkspaceLeaseError(
      workspaceLease
        ? 'AionCore가 보고한 작업공간 lease가 MindNProgress 요청과 일치하지 않습니다.'
        : '동일한 위임 ID가 작업공간 lease를 사용하는 다른 실행에 연결되어 있습니다.',
      workspaceLease,
      dispatch?.workspaceLease ?? null,
    )
  }

  targetConversationId = String(dispatch.conversationId ?? '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(targetConversationId)) {
    await restoreAiDelegationResumeReservation(reservedDelegation, 'AionUi가 유효한 위임 대화 ID를 반환하지 않았습니다.')
    if (workspaceLease && !reservedDelegation) {
      await workspacePoolManager.quarantine(workspaceLease.leaseId, 'AionUi가 유효한 위임 대화 ID를 반환하지 않았습니다.')
    }
    throw aiDelegationDispatchError('AionUi가 위임 대화 ID를 반환하지 않았습니다.')
  }
  if (workspaceLease) {
    try {
      workspaceLease = await workspacePoolManager.bindConversation(workspaceLease.leaseId, targetConversationId)
        ?? workspaceLease
    } catch (error) {
      await workspacePoolManager.quarantine(
        workspaceLease.leaseId,
        `AI 작업공간과 대화 연결을 확정하지 못했습니다: ${error?.message ?? String(error)}`,
      )
      const bindingError = aiDelegationDispatchError(
        'AI 작업공간과 대상 대화의 연결을 확정하지 못했습니다.',
        409,
        'AI_WORKSPACE_CONVERSATION_CONFLICT',
      )
      bindingError.details = { leaseId: workspaceLease.leaseId, conversationId: targetConversationId }
      throw bindingError
    }
  }
  if (delegatedConversationTitle) {
    try {
      await protectAionUiConversationTitle(targetConversationId, delegatedConversationTitle, targetHomeMachineId)
    } catch (error) {
      console.warn('[AI delegation conversation title protection]', JSON.stringify({
        mapId: map.id,
        cardId: targetCard.id,
        conversationId: targetConversationId,
        error: error?.message ?? String(error),
      }))
    }
  }

  attribution.conversationId = targetConversationId
  rememberAiConversationOrigin({
    conversationId: targetConversationId,
    mapId: map.id,
    cardId: targetCard.id,
    startedBy: attribution.startedBy,
    linkedAt: new Date().toISOString(),
    workspace: selection.workspace,
    workspacePoolId: workspaceLease?.poolId ?? null,
    homeMachineId: targetHomeMachineId,
  })
  aiConversationAttributions.set(conversationAttributionKey(map.id, targetCard.id), {
    mapId: map.id,
    cardId: targetCard.id,
    conversationId: targetConversationId,
    authorName: attribution.authorName,
    agentId: attribution.agentId,
    agentName: attribution.agentName,
    modelId: attribution.modelId,
    modelName: attribution.modelName,
    providerId: attribution.providerId,
    homeMachineId: targetHomeMachineId,
    startedBy: attribution.startedBy,
    linkedAt: new Date().toISOString(),
    refreshedAt: new Date().toISOString(),
  })
  await Promise.all([persistAiAttributions(), persistAiConversationAttributions(), persistAiConversationOrigins()])

  const { updatedMap, linkError } = await linkAiDelegationConversation({
    map, targetCard, targetConversationId, strategy, selection, targetHomeMachineId,
    workspaceLease, instruction, user, primarySelection: queuedDelegation?.primarySelection, runtimePolicyVerification, startedBy: attribution.startedBy,
  })

  const now = new Date().toISOString()
  const delegation = {
    ...(queuedDelegation ?? {}),
    ...(runtimePolicyVerification ? { runtimePolicyVerification } : {}),
    id,
    requestSignature,
    mapId: map.id,
    parentCardId: parentCard.id,
    parentCardLabel: parentCard.data?.label ?? parentCard.id,
    targetCardId: targetCard.id,
    targetCardLabel: targetCard.data?.label ?? targetCard.id,
    parentConversationId: parentAttribution.conversationId,
    parentHomeMachineId,
    targetConversationId,
    targetHomeMachineId,
    childOperationId: id,
    strategy,
    conversationAssessmentId: strategy === 'resume' ? queuedDelegation?.conversationAssessmentId ?? null : null,
    decisionReason,
    sourceRevision,
    instructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
    instructionHash: createHash('sha256').update(instruction).digest('hex'),
    ...initialAiDelegationRuntime(dispatch, now),
    linkError,
    startedBy: attribution.startedBy,
    workspaceLease,
    ...(reservedDelegation ? { resumesDelegationId: reservedDelegation.id } : {}),
    createdAt: queuedDelegation?.createdAt ?? now,
    updatedAt: now,
    ...(queuedDelegation ? { workspaceWaitCompletedAt: now } : {}),
  }
  delete delegation.pendingInstruction
  delete delegation.pendingSelection
  delete delegation.pendingWorkspaceHint
  delete delegation.workspaceWaitError
  if (reservedDelegation) {
    const superseded = {
      ...reservedDelegation,
      state: 'superseded',
      supersededByDelegationId: id,
      supersededAt: now,
      resumingByDelegationId: null,
      updatedAt: now,
    }
    aiDelegations.set(superseded.id, superseded)
    broadcastAiDelegationChange(superseded)
  }
  aiDelegations.set(id, delegation)
  await persistAiDelegations()
  broadcastAiDelegationChange(delegation)
  return { delegation, updatedMap }
}

function reconcilePreservedReleaseDelegationClosures() {
  return reconcilePreservedReleaseClosures({
    delegations: aiDelegations.values(),
    leaseFor: (leaseId) => workspacePoolManager.state?.leases?.[leaseId],
    busy: (id) => aiDelegationActions.has(id),
    update: updateAiDelegation,
  })
}

async function reconcileAiDelegationWorkspaceLeases() {
  await reconcileLostIntegrationWaits({ values: () => aiDelegations.values(), get: id => aiDelegations.get(id),
    workspacePool: workspacePoolManager, update: updateAiDelegation })
  // 풀 반환은 저장됐지만 위임 저장 전에 중단된 경우의 내구 receipt 대사.
  // 후속 위임/새 lease는 건드리지 않고 명시적으로 반환된 과거 기록만 종료한다.
  await reconcilePreservedReleaseDelegationClosures()
  const legacyIntegrationDirtyFailures = [...aiDelegations.values()].filter((delegation) =>
    delegation.state === 'failed'
    && delegation.childStatus === 'rejected'
    && !delegation.workspaceLease?.leaseId
    && delegation.childError === integrationWorktreeDirtyMessage
    && delegation.workspaceWaitError === integrationWorktreeDirtyMessage
    && typeof delegation.pendingInstruction === 'string'
    && delegation.pendingInstruction.trim()
    && delegation.pendingSelection
    && typeof delegation.pendingSelection === 'object')
  if (legacyIntegrationDirtyFailures.length > 0) {
    try {
      const integrationChanges = await workspacePoolManager.integrationTrackedChanges()
      const snapshot = workspacePoolManager.publicSnapshot()
      for (const delegation of legacyIntegrationDirtyFailures) {
        const now = new Date().toISOString()
        await updateAiDelegation(delegation.id, {
          state: integrationChanges.dirty ? 'waiting-integration-clean' : 'waiting-workspace',
          childStatus: null,
          childError: null,
          workspaceWaitError: integrationChanges.dirty ? integrationWorktreeDirtyMessage : null,
          integrationCleanTrackedChanges: integrationChanges.paths,
          integrationCleanWaitStartedAt: delegation.integrationCleanWaitStartedAt ?? now,
          legacyIntegrationCleanRecoveredAt: now,
          resource: {
            kind: integrationChanges.dirty ? 'integration_workspace' : 'workspace_pool',
            key: integrationChanges.dirty ? snapshot.integrationWorkspaceId : snapshot.poolId,
            projectRoot: delegation.pendingWorkspaceHint,
          },
          completedAt: null,
        })
      }
    } catch (error) {
      console.warn('[AI delegation integration clean startup recovery]', error)
    }
  }

  for (const delegation of aiDelegations.values()) {
    if (delegation.state !== 'resuming') continue
    await updateAiDelegation(delegation.id, {
      state: 'waiting-child-resume',
      resumingByDelegationId: null,
      resumeError: 'MindNProgress 재시작으로 완료되지 않은 재개 예약을 해제했습니다.',
    })
  }

  for (const delegation of aiDelegations.values()) {
    if (delegation.state !== 'failed'
      || delegation.childStatus !== 'completed'
      || delegation.workspaceResult?.status !== 'quarantined'
      || delegation.pendingRecovery
      || integrationRecoveryPending(delegation)
      || !delegation.workspaceLease?.leaseId) continue
    // 같은 카드의 후속 위임이 이미 성공했으면(예: 재적용 위임) 이전 체크포인트를 다시 통합하지 않는다. 사용자가 결과 보존 반환으로 정리한다.
    if (laterCompletedDelegationForCard(delegation, aiDelegations.values())) continue
    if (activeAiDelegationsForConversation(aiDelegations.values(), {
      mapId: delegation.mapId, targetCardId: delegation.targetCardId,
      targetConversationId: delegation.targetConversationId, excludeId: delegation.id,
    }).length) continue
    try {
      const workspaceResult = await workspacePoolManager.recoverUntrackedIntegrationFailure(
        delegation.workspaceLease.leaseId,
      ) ?? await workspacePoolManager.recoverCheckpointedFinalizationFailure(
        delegation.workspaceLease.leaseId,
      ) ?? await workspacePoolManager.recoverLegacyDirtyIntegration(delegation.workspaceLease.leaseId)
      if (workspaceResult?.status !== 'waiting-integration') continue
      await updateAiDelegation(delegation.id, {
        state: 'waiting-integration',
        childError: workspaceResult.childError ?? null,
        workspaceResult,
        workspaceError: null,
        parentDispatchState: null,
        parentTurnId: null,
        parentError: null,
        parentResource: null,
        wakeOperationId: null,
        reportReceipt: null, reportWaitReason: null, reportArchive: null,
        parentWakeRetry: null, parentRuntimeObservation: null,
        reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
        reportResultTurnId: null, reportPreparedAt: null,
        attemptHistory: aiDelegationAttemptHistory(delegation, '보존된 체크포인트와 통합 브랜치 검증 후 자동 통합 대기로 복구'),
        completedAt: null,
        legacyIntegrationRecoveredAt: new Date().toISOString(),
      })
      console.log(`[AI workspace pool] 체크포인트가 보존된 격리 작업을 통합 대기로 복구했습니다: ${delegation.id}`)
    } catch (error) {
      console.warn('[AI workspace pool checkpointed integration recovery]', JSON.stringify({
        delegationId: delegation.id,
        leaseId: delegation.workspaceLease.leaseId,
        error: error?.message ?? String(error),
      }))
    }
  }
}

// Runner 요청은 이 서버의 claim API가 열린 뒤에야 완료될 수 있다.
// 시작 전 복구에서 기다리면 원격 위임이 하나만 있어도 API 수신을 영원히 막는다.
async function reconcileAiDelegationWorkspaceLeasesAfterListen() {
  const delegations = [...aiDelegations.values()]
  if (await aionCoreSupportsWorkspaceLease()) {
    for (const delegation of delegations) {
      const suspiciousTerminalWorkspace = delegation.state === 'completed'
        && delegation.childStatus === 'completed'
        && ['failed-clean', 'cancelled', 'quarantined'].includes(delegation.workspaceResult?.status)
      if ((!shouldReconcileAiDelegationChildWorkspace(delegation) && !suspiciousTerminalWorkspace)
        || !delegation.childOperationId
        || !delegation.targetConversationId) continue
      try {
        const status = await fetchAionUiOn(
          delegationTargetMachineId(delegation),
          `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.childOperationId)}`,
          { timeoutMs: 3_000 },
        )
        await reconcileAiDelegationWorkspaceLeaseStatus(delegation, status, 'startup')
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        console.warn('[AI delegation workspace conversation recovery]', JSON.stringify({
          delegationId: delegation.id,
          leaseId: delegation.workspaceLease?.leaseId ?? null,
          error: error?.message ?? String(error),
        }))
      }
    }
  }

  const visited = new Set()
  for (const delegation of delegations) {
    const key = `${delegation.mapId}\u0000${delegation.targetCardId}\u0000${delegation.targetConversationId}`
    if (visited.has(key)) continue
    visited.add(key)
    const active = activeAiDelegationsForConversation(aiDelegations.values(), {
      mapId: delegation.mapId,
      targetCardId: delegation.targetCardId,
      targetConversationId: delegation.targetConversationId,
    })
    if (active.length < 2) continue
    const canonical = active[0]
    if (canonical.state === 'waiting-child-resume') continue
    for (const supersededCandidate of active.slice(1)) {
      if (supersededCandidate.state !== 'waiting-child-resume') continue
      const oldLeaseId = supersededCandidate.workspaceLease?.leaseId
      const canonicalLeaseId = canonical.workspaceLease?.leaseId
      let workspaceResult = supersededCandidate.workspaceResult ?? null
      if (oldLeaseId && oldLeaseId !== canonicalLeaseId) {
        workspaceResult = await workspacePoolManager.cancel(
          oldLeaseId,
          `새 위임 ${canonical.id}이 같은 카드와 대화의 작업을 이어받았습니다.`,
        )
      }
      await updateAiDelegation(supersededCandidate.id, {
        state: 'superseded',
        supersededByDelegationId: canonical.id,
        supersededAt: new Date().toISOString(),
        workspaceResult,
      })
    }
  }
}

const aiDelegationPollErrorKeys = new Map()

function finalizedOwnWorkspaceLease(delegation) {
  return aiDelegationFinalizedOwnLease(delegation, {
    leases: localWorkspacePoolManager.state?.leases ?? {},
    delegations: aiDelegations.values(),
  })
}

async function reconcileAiDelegationWorkspaceLeaseStatus(delegation, status, source) {
  const actualLease = status?.workspaceLease ?? null
  const expectedLease = delegation.workspaceLease ?? null
  if (delegation.resultCorrection && (!aiDelegationWorkspaceLeaseMatches(expectedLease, actualLease)
    || status.conversationId !== delegation.targetConversationId || status.operationId !== delegation.childOperationId)) {
    const workspaceResult = await workspacePoolManager.quarantine(expectedLease?.leaseId,
      '결과 정정 operation·원 담당자·lease 불일치로 통합 잠금을 유지합니다.')
    await updateAiDelegation(delegation.id, { state: 'recovery-required', workspaceResult,
      resultCorrection: { ...delegation.resultCorrection, phase: 'held' }, childError: workspaceResult?.error })
    return false
  }
  if (!actualLease?.leaseId) {
    if (!expectedLease?.leaseId) return true
    await updateAiDelegation(delegation.id, {
      state: 'recovery-required',
      childStatus: 'interrupted-by-workspace-conflict',
      childError: 'AionCore가 위임 실행에 실제 사용한 작업공간 lease를 반환하지 않아 안전하게 완료 여부를 판단할 수 없습니다.',
      recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
      workspaceLeaseReconciledAt: new Date().toISOString(),
      workspaceLeaseReconciliationSource: source,
      resource: null,
    })
    return false
  }

  if (aiDelegationWorkspaceLeaseMatches(expectedLease, actualLease)) {
    // 같은 실행이 끝났고 이 위임이 작업공간 마무리까지 마친 lease라면, 완료 기록 저장만 실패한 경우다.
    // 끝난 lease에 다시 연결하면 충돌로 판단하므로 연결하지 않고 아래 완료 처리(마무리는 저장된 결과 반환)를 이어간다.
    if (['completed', 'failed'].includes(status?.state) && finalizedOwnWorkspaceLease(delegation)) return true
    try {
      const reboundLease = await workspacePoolManager.bindConversation(
        actualLease.leaseId,
        delegation.targetConversationId,
      )
      if (!aiDelegationWorkspaceLeaseMatches(actualLease, reboundLease)) {
        throw new Error('작업공간 lease가 더 이상 활성 상태가 아니거나 실제 실행 정보와 일치하지 않습니다.')
      }
      return true
    } catch (error) {
      await updateAiDelegation(delegation.id, {
        state: 'recovery-required',
        childStatus: 'interrupted-by-workspace-conflict',
        childError: `AI 대화와 작업공간 lease 연결을 복구하지 못했습니다: ${error?.message ?? String(error)}`,
        recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
        workspaceLeaseReconciledAt: new Date().toISOString(),
        workspaceLeaseReconciliationSource: source,
        resource: null,
      })
      return false
    }
  }

  let recoveredLease = actualLease
  let recoveryError = null
  try {
    recoveredLease = await workspacePoolManager.reuseLease(actualLease.leaseId, {
      mapId: delegation.mapId,
      cardId: delegation.targetCardId,
      conversationId: delegation.targetConversationId,
    })
    if (!aiDelegationWorkspaceLeaseMatches(actualLease, recoveredLease)) {
      throw new Error('AionCore 응답과 로컬 작업공간 lease 정보가 일치하지 않습니다.')
    }
  } catch (error) {
    recoveryError = error?.message ?? String(error)
    await workspacePoolManager.quarantine(
      actualLease.leaseId,
      `AionCore의 실제 작업공간 lease를 안전하게 복구하지 못했습니다: ${recoveryError}`,
    )
  }

  const oldLeaseId = expectedLease?.leaseId
  let previousWorkspaceResult = null
  if (!recoveryError && oldLeaseId && oldLeaseId !== actualLease.leaseId) {
    previousWorkspaceResult = await workspacePoolManager.cancel(
      oldLeaseId,
      `AionCore가 보고한 실제 lease ${actualLease.leaseId}로 위임 정합성을 복구했습니다.`,
    )
  }

  await updateAiDelegation(delegation.id, {
    state: 'recovery-required',
    childStatus: 'interrupted-by-workspace-mismatch',
    childError: recoveryError
      ? `AionCore의 실제 작업공간 lease를 확인했지만 안전하게 복구하지 못했습니다: ${recoveryError}`
      : 'MindNProgress에 저장된 작업공간과 AionCore가 실제 사용한 작업공간이 달라 실제 lease로 복구했습니다. 작업 상태를 확인한 뒤 명시적으로 재개하세요.',
    workspaceLease: recoveredLease,
    workspaceResult: previousWorkspaceResult,
    workspaceError: recoveryError,
    recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
    workspaceLeaseReconciledAt: new Date().toISOString(),
    workspaceLeaseReconciliationSource: source,
    resource: null,
  })
  return false
}

// 마지막 left text/tips 메시지 하나를 결과로 캡처한다. 12,000자를 넘으면 본문 끝에 절단을
// 명시하고, 위임 결과(fullPath=delegation)는 전체 원문을 별도 보관본으로 남긴다.
async function latestAssistantResultCapture(conversationId, { fullPath = 'delegation' } = {}) {
  try {
    const messagePage = await fetchAionUiOn(conversationHomeMachineId(conversationId), `/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=100&content_mode=full`, { timeoutMs: 30_000 })
    const messages = Array.isArray(messagePage?.items) ? messagePage.items : Array.isArray(messagePage) ? messagePage : []
    return buildAiDelegationResultCapture(messages, { readContent: readAionUiMessageContent, fullPath })
  } catch (shutdownError) {
    throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
    return null
  }
}

async function captureAiDelegationChildResult(delegation) {
  if (delegation?.childResultSnapshot) return delegation
  // 실행 턴이 없는 접수 거절에 수동 작업의 최신 중간 답변을 결과로 붙이지 않는다.
  if (!delegation?.childTurnId) return delegation
  const lastAttempt = Date.parse(String(delegation?.childResultCaptureAttemptedAt ?? ''))
  if (Number.isFinite(lastAttempt) && Date.now() - lastAttempt < 10_000) return delegation
  const result = await latestAssistantResultCapture(delegation?.targetConversationId)
  const attemptedAt = new Date().toISOString()
  return updateAiDelegation(delegation.id, result
    ? {
        childResultSnapshot: result.snapshot,
        childResultHash: result.snapshotHash,
        childResultTurnId: delegation?.childTurnId ?? null,
        childResultCapturedAt: attemptedAt,
        childResultCaptureAttemptedAt: attemptedAt,
        childResultCapture: result.capture,
        childResultFull: result.full,
      }
    : { childResultCaptureAttemptedAt: attemptedAt })
}

async function aiWorkspaceCandidates({ map, group, machineId }) {
  const collect = (document) => (document?.nodes ?? []).filter((node) => !node.data.reference)
    .flatMap((node) => aiConversationLinksFromData(node.data).map((link) => ({ ...link, reason: `${document.title} · ${node.data.label}` })))
    .filter((link) => conversationHomeMachineId(link.conversationId, link) === machineId)
  let links = collect(map)
  if (!links.length && group) {
    const documents = await Promise.all(group.mapIds.filter((id) => id !== map?.id).map(readMap))
    links = documents.filter((item) => item && !item.trashedAt && !item.archivedAt).flatMap(collect)
  }
  const unique = [...new Map(links.map((link) => [link.conversationId, link])).values()]
  let lookups = 0
  return (await Promise.all(unique.map(async (link) => {
    let workspace = link.workspace || aiConversationOrigins.get(link.conversationId)?.workspace
    if (!workspace && lookups++ < 5) {
      try {
        workspace = aiConversationLinkFromAionUiConversation(await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(link.conversationId)}`))?.workspace
      } catch (shutdownError) {
        throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
        // 추천 조회 실패는 기본값으로 대체하지 않는다.
      }
    }
    return workspace ? { workspace, reason: link.reason } : null
  }))).filter(Boolean)
}

function aiDelegationResultSection(reportResult) {
  if (reportResult.availability === 'captured') {
    const capture = reportResult.capture ?? {}
    const notes = [
      capture.truncated ? `> 결과 절단: 원문 ${Number(capture.originalLength).toLocaleString('en-US')}자 중 앞 ${Number(capture.inlineLimit).toLocaleString('en-US')}자만 위에 포함했고 본문 끝에 절단 표시를 붙였습니다. ${capture.fullTextStored ? '전체 원문은 mindnprogress_list_ai_delegations(includeResult=true, includeFullResult=true)의 resultFull로 확인하세요.' : '전체 원문은 실행 대화 전문(mindnprogress_get_ai_conversation_transcript)에서 확인하세요.'} 잘린 부분을 확인하기 전에는 결과 전체를 검토한 것으로 판단하지 마세요.` : '',
      capture.splitSuspected ? '> 결과 분할 가능성(추정): 같은 실행 턴의 앞선 텍스트 메시지가 캡처한 마지막 메시지보다 깁니다. 최종 보고가 여러 메시지로 나뉘었을 수 있으므로 실행 대화 전문(mindnprogress_get_ai_conversation_transcript)에서 앞선 응답을 확인하세요.' : '',
      capture.messageType === 'tips' ? '> 캡처한 마지막 메시지는 일반 답변(text)이 아니라 tips 유형입니다. 실제 완료 보고인지 실행 대화에서 확인하세요.' : '',
    ].filter(Boolean)
    return `## 하위 AI의 마지막 응답\n\n${reportResult.text}\n\n${notes.length ? `${notes.join('\n')}\n\n` : ''}`
  }
  if (reportResult.availability === 'integrity-failed') {
    return `## 하위 AI 원문 무결성 오류\n\n저장된 결과의 해시 또는 실행 턴이 위임 기록과 일치하지 않아 원문을 전달하지 않았습니다. 대화의 최신 응답으로 대체하지 말고 위임 기록과 원본 대화를 별도로 검토하세요.\n\n`
  }
  return `## 하위 AI 원문 미캡처\n\n이 위임의 하위 AI 원문은 MindNProgress 위임 기록에 캡처되지 않아 재전달할 수 없습니다. 다른 작업이 이어졌을 수 있는 대화의 최신 응답으로 대체하지 않았으며, 아래 작업공간·체크포인트·통합 정보만 확인된 결과입니다.\n\n`
}

async function parentWakeInstruction(delegation, reportResult = aiDelegationReportResult(delegation)) {
  if (isAiDelegationStartupFailure(delegation)) return aiDelegationStartupFailureInstruction(delegation)
  const parentMapId = delegation.parentMapId ?? delegation.mapId
  const parentProject = delegation.groupId ? null : await groupProjects.forDocument(parentMapId)
  const groupCoordinator = Boolean(delegation.groupId) || (parentProject?.role === 'coordinator'
    && documentRoot(await readMap(parentMapId))?.id === delegation.parentCardId)
  const approvalInstruction = groupCoordinator ? `${AI_EXECUTION_APPROVAL_INSTRUCTION}\n\n${GROUP_APPROVAL_INSTRUCTION}\n\n` : ''
  const followupInstruction = groupCoordinator ? GROUP_AI_DELEGATION_FOLLOWUP_INSTRUCTION : AI_DELEGATION_FOLLOWUP_INSTRUCTION
  const integrationFailure = delegation.integrationStatus && delegation.integrationStatus !== 'completed'
    ? delegation.integrationError ?? delegation.workspaceError ?? delegation.integrationStatus
    : null
  const outcome = integrationFailure
    ? `작업 완료 후 필수 체크포인트 또는 통합 실패 (${integrationFailure})`
    : delegation.workspaceError
      ? `작업 완료 후 통합 실패 (${delegation.workspaceError})`
      : aiDelegationSucceeded(delegation)
        ? '완료'
        : `실패 또는 중단 (${delegation.childError ?? '상세 원인 없음'})`
  const workspaceResult = delegation.workspaceResult
    ? `- 작업공간: ${delegation.workspaceResult.workspaceId ?? delegation.workspaceLease?.workspaceId ?? '미확인'}\n- 체크포인트: ${delegation.workspaceResult.headCommit ?? '변경 없음'}\n- 통합 커밋: ${delegation.workspaceResult.integratedCommit ?? '통합되지 않음'}\n- 작업공간 결과: ${delegation.workspaceResult.status ?? '미확인'}\n`
    : ''
  const conversationDisplay = await resolveAiConversationSource(
    delegation.targetConversationId,
    delegationTargetMachineId(delegation),
    delegationParentMachineId(delegation),
  )
  return prependAiConversationSource(`# MindNProgress 하위 AI 작업 결과

상위 카드에서 위임한 하위 카드 작업이 ${outcome} 상태가 되었습니다.
대상 문서: ${delegation.mapId}. 상위 문서: ${delegation.parentMapId ?? delegation.mapId}.

- 위임 ID: ${delegation.id}
- 상위 카드: ${delegation.parentCardLabel ?? '상위 카드'} (${delegation.parentCardId ?? '미확인'})
- 하위 카드: ${delegation.targetCardLabel} (${delegation.targetCardId})
- 실행 대화: ${conversationDisplay.displayLabel}
- 하위 실행 턴: ${delegation.childTurnId ?? '미확인'}
- 결과 원문: ${reportResult.availability === 'captured' ? `캡처됨${reportResult.capture?.truncated ? ` (${Number(reportResult.capture.inlineLimit).toLocaleString('en-US')}자 초과로 절단됨, 아래 결과 절단 안내 참조)` : ''}` : reportResult.availability === 'integrity-failed' ? '무결성 오류로 제외됨' : '캡처되지 않음'}
- 선택 방식: ${delegation.strategy === 'resume' ? '기존 대화 이어가기' : '새 대화 시작'}
- 선택 이유: ${delegation.decisionReason}
${workspaceResult}

당신은 이 하위 작업을 위임한 상위 AI입니다. 위 상위 문서·카드의 원래 목표와 맡은 범위를 기준으로 아래 결과를 판단하세요.

${approvalInstruction}${followupInstruction}

${aiDelegationResultSection(reportResult)}## 상위 AI의 결과 처리

${AI_DELEGATION_REPORT_INSTRUCTION}

목표 대비 달성 여부와 판정 근거, 남은 필수 작업을 먼저 보고하세요. 보완을 이어가면 미충족 조건과 종료 조건을, 보완을 마치면 완료 근거와 다음 단계를 명시하세요. 선택 개선은 별도 제안으로 구분하세요.`, 'report', conversationDisplay)
}

function aiDelegationRecoveryKey(delegation) {
  return [
    Number(delegation?.recoveryAttempt ?? 0),
    String(delegation?.recoveryRequiredAt ?? ''),
    String(delegation?.state ?? ''),
  ].join(':')
}

function parentRecoveryInstruction(delegation, conversationDisplayLabel = delegation.targetConversationId) {
  const error = delegation.integrationError ?? delegation.childError ?? delegation.workspaceError ?? '상세 원인 없음'
  const checkpoint = delegation.workspaceResult?.status === 'checkpoint-required'
    ? `- 체크포인트 회차: ${delegation.workspaceResult.checkpointRound ?? '미확인'}\n`
    : ''
  const result = delegation.childResultSnapshot
  return `# MindNProgress 하위 AI 작업 복구 필요

상위 카드에서 위임한 하위 카드 작업이 완료 보고 전 복구 필요 상태가 되었습니다. 이 알림은 완료 보고가 아니며 기존 위임은 아직 활성 상태입니다.

- 위임 ID: ${delegation.id}
- 하위 카드: ${delegation.targetCardLabel} (${delegation.targetCardId})
- 실행 대화: ${conversationDisplayLabel}
- 상태: ${delegation.state}
${checkpoint}- 원인: ${error}

${result ? `## 보존된 하위 AI의 마지막 응답\n\n${result}\n\n` : ''}같은 작업을 새로 위임하지 마세요. MindNProgress에서 기존 위임과 하위 카드·작업공간 상태를 확인한 뒤, 안전하게 이어갈 수 있을 때만 mindnprogress_recover_ai_delegation으로 기존 위임을 복구하세요. 자동 판단이 어렵다면 사용자에게 현재 상태와 필요한 확인을 알리세요.`
}

async function ensureAiDelegationNotification(delegation, { kind, message, dedupeKey, type = 'ai-delegation' }) {
  const notificationKey = `${kind}NotificationKey`
  if (delegation?.[notificationKey] === dedupeKey) return delegation
  const recipient = users.find((candidate) => candidate.id === delegation?.startedBy
    && candidate.role === 'editor' && candidate.active !== false)
  const map = await readMap(delegation?.mapId)
  const node = map?.nodes.find((candidate) => candidate.id === delegation?.targetCardId)
  if (!recipient || !map || map.trashedAt || !node) return delegation
  const notification = await createNotification(recipient, {
    type,
    delegationId: delegation.id,
    delegationKind: kind,
    mapId: map.id,
    mapTitle: map.title,
    nodeId: node.id,
    nodeLabel: node.data?.label ?? delegation.targetCardLabel ?? node.id,
    message,
    actor: systemUser,
    dedupeKey,
  })
  return updateAiDelegation(delegation.id, {
    [notificationKey]: dedupeKey,
    [`${kind}NotificationId`]: notification.id,
    [`${kind}NotifiedAt`]: notification.createdAt,
  })
}

async function ensureCheckpointRequiredNotification(delegation, workspaceResult) {
  const round = Number(workspaceResult?.checkpointRound ?? 0)
  return ensureAiDelegationNotification(delegation, {
    kind: 'checkpoint',
    dedupeKey: `ai-delegation-checkpoint:${delegation.id}:${round}`,
    message: `하위 AI 작업은 종료됐지만 명시적 체크포인트가 없어 자동 보완을 요청했습니다. (회차 ${round || '미확인'})`,
  })
}

async function validateAiDelegationAction(request, delegation, body, approvalRequired = false, { requireConversationLinks = true } = {}) {
  const human = !hasValidIntegrationBearer(request) && Boolean(getSignedInUser(request))
  const source = human ? null : delegationSourceForRequest(integrationRequestScope(request), delegation.parentMapId ?? delegation.mapId)
  return validateAiDelegationScope(delegation, body, { human, source }, approvalRequired, { requireConversationLinks })
}

async function validateAiDelegationScope(delegation, body, { human, source }, approvalRequired = false, { requireConversationLinks = true } = {}) {
  const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status, groupProjectError: true }) }
  const parentMapId = delegation.parentMapId ?? delegation.mapId
  if (!human) {
    if (!source || source.cardId !== delegation.parentCardId) fail('이 위임을 관리하는 상위 카드에서만 처리할 수 있습니다.', 403)
    const ownerMap = await readMap(parentMapId)
    const owner = ownerMap?.nodes.find((node) => node.id === delegation.parentCardId)
    if (source.conversationId && !isAiConversationLinked(owner?.data, source.conversationId)) fail('현재 AI 대화가 상위 카드에 연결되어 있지 않습니다.', 403)
  }
  if (body.expectedUpdatedAt && body.expectedUpdatedAt !== delegation.updatedAt) fail('위임 상태가 변경됐습니다. 상태를 다시 확인하세요.')
  const map = await readMap(delegation.mapId)
  const parent = parentMapId === delegation.mapId ? map : await readMap(parentMapId)
  const target = map?.nodes.find((node) => node.id === delegation.targetCardId)
  const parentCard = parent?.nodes.find((node) => node.id === delegation.parentCardId)
  if (!target || !parentCard || map.trashedAt || parent.trashedAt) fail('위임 문서 또는 카드를 찾을 수 없습니다.', 404)
  if (requireConversationLinks
    && (!isAiConversationLinked(target.data, delegation.targetConversationId) || !isAiConversationLinked(parentCard.data, delegation.parentConversationId))) fail('기존 상위·대상 대화의 카드 연결이 변경됐습니다.')
  if (delegation.groupId) {
    if (await groupProjects.authorizeDelegation(parent, parentCard.id, map, target.id) !== delegation.groupId) fail('그룹 소속 또는 총괄 문서가 변경됐습니다.')
    const context = await groupProjects.context(delegation.groupId)
    if (approvalRequired && delegation.groupProjectVersion !== undefined && delegation.groupProjectVersion !== context.project.version) fail('위임 이후 기획 기준이 변경됐습니다. 변경된 계획을 제안하고 사용자 승인을 다시 확인하세요.')
    if (human && body.groupVersion !== context.project.version) fail('최신 그룹 기준을 확인한 뒤 다시 요청하세요.')
  }
  if (human && (body.expectedUpdatedAt !== delegation.updatedAt || body.sourceRevision !== parent.version || body.targetRevision !== map.version)) fail('문서 또는 위임 상태가 변경됐습니다. 최신 내용을 불러오세요.')
  if (approvalRequired && human && body.confirmApprovedScope !== true) fail('기존 승인 계획과 현재 범위가 같음을 사용자가 확인해야 재개할 수 있습니다.', 400)
  return { human, map, parent, target }
}

function settledIntegrationRecoveryResult(delegation, recovery) {
  const lease = workspacePoolManager.state?.leases?.[delegation.workspaceLease?.leaseId]
  const history = lease?.integrationRecoveryHistory?.at(-1)
  const expectedType = recovery.failureCategory === 'workspace-local-changes' ? 'local-changes' : recovery.failureCategory
  const result = lease?.result
  if (!lease || history?.type !== expectedType || !(Date.parse(history.recoveredAt) >= Date.parse(recovery.requestedAt))
    || !history.previousResult || !['waiting-integration', 'completed'].includes(result?.status)
    || !['waiting-integration', 'completed'].includes(lease.status)
    || lease.mapId !== delegation.mapId || lease.cardId !== delegation.targetCardId || lease.conversationId !== delegation.targetConversationId
    || lease.jobId !== delegation.workspaceLease.jobId || lease.workspaceId !== delegation.workspaceLease.workspaceId
    || !Object.entries(delegation.workspaceResult).every(([key, value]) => JSON.stringify(history.previousResult[key]) === JSON.stringify(value))) return null
  return result
}

const integrationRecoveryQueue = createIntegrationRecoveryQueue({
  get: id => aiDelegations.get(id), save: async (id, patch) => {
    const previous = aiDelegations.get(id)
    try { return await updateAiDelegation(id, patch) } catch (error) {
      if (aiDelegations.get(id)?.integrationRecoveryRequest === patch.integrationRecoveryRequest) aiDelegations.set(id, previous)
      throw error
    }
  },
  isStopping: () => runtimeLifecycle.signal.aborted, failureMessage: error => safeDelegationFailureMessage(error.message),
  check: async (delegation, recovery) => {
    // pool 내구 기록은 승인된 같은 요청의 검증 완료 증거다. 응답/위임 기록 저장 유실 후 새 Git 작업을 만들지 않는다.
    if (settledIntegrationRecoveryResult(delegation, recovery)) return
    const user = users.find(candidate => candidate.id === recovery.authorization.editorId && candidate.active !== false)
    if (!canEdit(user)) throw Object.assign(new Error('통합 재시도 요청 계정의 편집 권한을 확인할 수 없습니다.'), { reasonCode: 'AI_DELEGATION_INTEGRATION_RECOVERY_PERMISSION_CHANGED' })
    const competing = activeAiDelegationsForConversation(aiDelegations.values(), {
      mapId: delegation.mapId, targetCardId: delegation.targetCardId, targetConversationId: delegation.targetConversationId, excludeId: delegation.id,
    })
    if (competing.length) throw Object.assign(new Error('같은 대화에서 다른 위임이 진행 중입니다.'), { code: 'AI_DELEGATION_ALREADY_ACTIVE' })
    if (aiDelegationReportResult(delegation).availability === 'integrity-failed') throw Object.assign(new Error('기존 완료 결과의 해시 또는 실행 턴이 변경됐습니다.'), { code: 'AI_DELEGATION_RESULT_INTEGRITY_FAILED' })
    await validateAiDelegationScope(delegation, { ...recovery.scope, expectedUpdatedAt: delegation.updatedAt }, recovery.authorization, true)
    const conversation = await fetchAiConversationRuntime(delegation.targetConversationId)
    const runtime = normalizeAiConversationRuntime(delegation.targetConversationId, conversation)
    if (runtime.state !== 'idle') throw Object.assign(new Error(`대상 대화가 ${runtime.state} 상태이므로 통합을 재시도할 수 없습니다.`), { reasonCode: 'AI_DELEGATION_RECOVERY_CONVERSATION_BUSY' })
  },
  recover: (delegation, recovery) => {
    const settled = settledIntegrationRecoveryResult(delegation, recovery)
    if (settled) return settled
    const method = recovery.failureCategory === 'integration-git-lock' ? 'recoverIntegrationGitLockFailure'
      : recovery.failureCategory === 'integration-head-changed' ? 'recoverIntegrationHeadChangedFailure'
      : recovery.failureCategory === 'integration-git-status-failed' ? 'recoverIntegrationGitStatusFailure'
      : recovery.failureCategory === 'integration-candidate-worktree-dirty' ? 'recoverIntegrationCandidateWorktreeFailure' : 'recoverLocalChangesIntegrationFailure'
    return workspacePoolManager[method](delegation.workspaceLease.leaseId,
      { mapId: delegation.mapId, cardId: delegation.targetCardId, conversationId: delegation.targetConversationId },
      ...(recovery.untrackedMetaRecovery ? [{ untrackedMetaRecovery: recovery.untrackedMetaRecovery }] : []))
  },
  successPatch: (delegation, workspaceResult) => ({
    state: workspaceResult.status === 'completed' ? 'waiting-parent' : 'waiting-integration', childError: workspaceResult.childError ?? null,
    workspaceResult, workspaceError: null, integrationError: null,
    parentDispatchState: null, parentTurnId: null, parentError: null, parentResource: null,
    wakeOperationId: null, reportReceipt: null, reportWaitReason: null, reportArchive: null,
    parentWakeRetry: null, parentRuntimeObservation: null,
    reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
    reportResultTurnId: null, reportPreparedAt: null, completedAt: null,
    integrationRecoveryRequestedAt: delegation.integrationRecoveryRequest.requestedAt,
    attemptHistory: aiDelegationAttemptHistory(delegation, '사용자가 통합 차단 원인 해소 후 완료 커밋의 통합 재시도 요청'),
  }),
})

function startIntegrationRecovery(id) {
  if (aiDelegationActions.has(id) || runtimeLifecycle.signal.aborted || integrationRecoveryQueue.running.has(id)) return
  aiDelegationActions.add(id)
  void trackStorageBackground(() => integrationRecoveryQueue.run(id)).catch(error => {
    if (!runtimeLifecycle.signal.aborted) console.warn('[AI integration recovery]', { delegationId: id, code: error.code ?? 'RECOVERY_STORAGE_FAILED' })
  }).finally(() => aiDelegationActions.delete(id))
}

function integrationRecoveryResponse(response, receipt) {
  return sendJson(response, 202, { delegation: delegationPublicView(receipt.delegation), repeated: receipt.repeated,
    recovery: { kind: 'retry-integration', requestId: receipt.delegation.integrationRecoveryRequest.requestId,
      status: receipt.delegation.integrationRecoveryRequest.status, reusedWorkspace: true, reusedConversation: true, childReexecuted: false } })
}

async function recoverExpiredAiDelegationDispatch(delegation, machineId) {
  const origins = [...aiConversationOrigins.values()].filter((origin) => origin.mapId === delegation.mapId
    && origin.cardId === delegation.targetCardId && origin.startedBy === delegation.startedBy
    && conversationHomeMachineId(origin.conversationId, origin) === machineId)
  if (!origins.length || origins.length > 10) throw aiDelegationDispatchError('원본 실행 기록이 만료됐고 시작 카드 기준으로 복구 대화를 한정하지 못했습니다.', 409)
  const matches = []
  for (const origin of origins) {
    const conversation = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(origin.conversationId)}`).catch((error) => {
      if (error.status === 404) return null
      throw error
    })
    if (!conversation || !sameExecutionWorkspace(conversation.extra?.workspace, delegation.workspaceLease.projectRoot)) continue
    let before = ''
    for (let page = 0; page < 20; page++) {
      const query = new URLSearchParams({ limit: '100', content_mode: 'full', ...(before ? { before } : {}) })
      const messages = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(origin.conversationId)}/messages?${query}`)
      if (!Array.isArray(messages?.items) || typeof messages.has_more_before !== 'boolean') throw aiDelegationDispatchError('최초 위임 전문의 조회 범위를 확증하지 못했습니다.', 409)
      if (!messages.has_more_before) {
        const first = [...messages.items].sort((a, b) => Number(a.created_at) - Number(b.created_at)).find((message) => message.type === 'text')
        try { matches.push(verifyAiDelegationOriginalMessage(delegation, origin, conversation, first)) }
        catch (error) { if (error.code !== 'AI_DELEGATION_ORIGINAL_MESSAGE_UNCONFIRMED') throw error }
        break
      }
      if (!messages.oldest_cursor || messages.oldest_cursor === before || page === 19) throw aiDelegationDispatchError('최초 위임 전문까지 확인하지 못했습니다. 내용을 생략하여 복구하지 않습니다.', 409)
      before = messages.oldest_cursor
    }
  }
  if (matches.length !== 1) throw aiDelegationDispatchError('최초 위임 전문·해시·시작 카드·lease가 일치하는 대화를 하나로 확증하지 못했습니다.', 409)
  return { ...matches[0], operationId: delegation.childOperationId, turnId: null }
}

async function restoreConfirmedAiDelegationDispatch(delegation, map, parentMap, user) {
  const machineId = delegationTargetMachineId(delegation)
  let dispatch
  try { dispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, { machineId, operationId: delegation.childOperationId }) }
  catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (error.code !== 'AI_DELEGATION_STATUS_NOT_FOUND') throw error
    dispatch = await recoverExpiredAiDelegationDispatch(delegation, machineId)
  }
  const conversationId = String(dispatch.conversationId ?? '')
  if (!dispatch.recoveryProof && !['completed', 'failed', 'recovery_required', 'waiting_resume'].includes(dispatch.state)) {
    throw aiDelegationDispatchError('기존 실행이 아직 진행·대기 중이거나 상태가 불명확하여 복구하지 않았습니다.', 409)
  }
  if (dispatch.operationId !== delegation.childOperationId || !validAiConversationId(conversationId)
    || (delegation.targetConversationId && delegation.targetConversationId !== conversationId)
    || !aiDelegationWorkspaceLeaseMatches(delegation.workspaceLease, dispatch.workspaceLease)) {
    throw aiDelegationWorkspaceLeaseError('기존 실행의 대화·작업공간을 확증하지 못해 복구하지 않았습니다.', delegation.workspaceLease, dispatch.workspaceLease)
  }
  const parent = parentMap.nodes.find((node) => node.id === delegation.parentCardId)
  if (!isAiConversationLinked(parent?.data, delegation.parentConversationId)
    || (!delegation.groupId && !isHierarchyDescendant(map, delegation.parentCardId, delegation.targetCardId))) {
    throw aiDelegationDispatchError('기존 상위 대화 연결 또는 하위 카드 관계가 변경되었습니다.', 409)
  }
  const origin = aiConversationOrigins.get(conversationId)
  if (origin && (origin.mapId !== map.id || origin.cardId !== delegation.targetCardId)) {
    throw aiDelegationDispatchError('생성된 대화는 다른 시작 카드에 귀속되어 있습니다.', 409)
  }
  const conversation = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}`)
  if (conversation?.id !== conversationId || normalizeAiConversationRuntime(conversationId, conversation).state !== 'idle') {
    throw aiDelegationDispatchError('기존 대화가 실행 중이거나 상태를 확인할 수 없어 복구하지 않았습니다.', 409)
  }
  if (!sameExecutionWorkspace(aiConversationLinkFromAionUiConversation(conversation)?.workspace, delegation.workspaceLease.projectRoot)) {
    throw aiDelegationDispatchError('기존 대화의 실제 작업 디렉토리가 배정된 작업공간과 달라 복구하지 않았습니다.', 409)
  }
  const selection = aiDelegationSelectionFromSource(delegation.pendingSelection)
  if (!selection) throw aiDelegationDispatchError('기존 실행의 AI 설정을 확인할 수 없습니다.', 409)
  let duplicateAllocationRecovery
  if (delegation.strategy === 'resume' && delegation.failureReasonCode === 'AI_WORKSPACE_CONVERSATION_CONFLICT'
    && !dispatch.recoveryProof && delegation.id === delegation.childOperationId) {
    const leases = workspacePoolManager.state?.leases ?? {}
    const referenced = referencedHistoryIds([...aiDelegations.values(), ...groupDocumentInstructions.values()], new Set(Object.keys(leases)))
    duplicateAllocationRecovery = { requestId: delegation.id, createdAt: delegation.createdAt,
      leaseIds: Object.values(leases).filter(lease => lease.conversationId === conversationId && lease.status === 'leased'
        && lease.leaseId !== delegation.workspaceLease.leaseId && !referenced.has(lease.leaseId) && !lease.ownership).map(lease => lease.leaseId) }
  }
  const workspaceLease = await workspacePoolManager.reactivateQuarantinedLease(delegation.workspaceLease.leaseId, {
    mapId: map.id, cardId: delegation.targetCardId, conversationId,
    failureCategory: 'confirmed-dispatch', confirmedDispatchLease: dispatch.workspaceLease,
    ...(duplicateAllocationRecovery ? { duplicateAllocationRecovery } : {}),
  })
  const link = normalizeAiConversationLink({
    conversationId, homeMachineId: machineId, agent: selection.agent, model: selection.model,
    providerId: selection.providerId, mode: selection.mode, thoughtLevel: selection.thoughtLevel,
    skills: selection.enabledSkillIds.map((id) => ({ id, label: id })),
    mcpServers: selection.mcpIds.map((id) => ({ id, label: id })), workspace: workspaceLease.projectRoot,
    startedBy: { id: delegation.startedBy, label: user.name },
    startedAt: normalizedIsoDate(conversation.created_at) ?? delegation.createdAt, linkedAt: new Date().toISOString(),
  })
  const linked = delegation.strategy === 'resume'
    ? { updatedMap: map, linkError: delegation.linkError ?? null }
    : delegation.primarySelection
    ? await linkAiDelegationConversation({ map, targetCard: map.nodes.find((node) => node.id === delegation.targetCardId),
        targetConversationId: conversationId, strategy: 'new', selection: { ...selection, workspace: workspaceLease.projectRoot }, targetHomeMachineId: machineId,
        workspaceLease, instruction: delegation.pendingInstruction ?? delegation.instructionPreview, user,
        primarySelection: delegation.primarySelection, startedBy: delegation.startedBy, startedAt: link.startedAt })
    : { updatedMap: await linkStoredConversation(map.id, delegation.targetCardId, conversationId, link, user), linkError: null }
  const updatedMap = linked.updatedMap
  rememberAiConversationOrigin({ conversationId, mapId: map.id, cardId: delegation.targetCardId,
    startedBy: delegation.startedBy, homeMachineId: machineId, linkedAt: link.linkedAt,
    workspace: workspaceLease.projectRoot, workspacePoolId: workspaceLease.poolId })
  await persistAiConversationOrigins()
  const updated = await updateAiDelegation(delegation.id, { targetConversationId: conversationId, workspaceLease, linkError: linked.linkError,
    dispatchRecoveryProof: dispatch.recoveryProof ?? { kind: 'original-operation', operationId: delegation.childOperationId },
    childTurnId: dispatch.turnId ?? null, dispatchLinkRecoveredAt: new Date().toISOString(),
    attemptHistory: aiDelegationAttemptHistory(delegation, '기존 실행 조회와 Git·세션 검증 후 누락된 대화 연결 복구') })
  if (!delegation.primarySelection) broadcastEvent({ type: 'ai-conversation-linked', mapId: map.id, nodeId: delegation.targetCardId,
    conversationId, conversation: link, sourceClientId: null, updatedAt: updatedMap.updatedAt, updatedBy: publicUser(user) })
  return { delegation: updated, map: updatedMap }
}

// 대상 AI 대화의 삭제를 Aion 보관 상태 조회로 확인한다. exists=false 응답만 삭제로 인정하고,
// 404·연결 실패·형식 오류는 삭제 근거가 아니다(대화 연결 삭제와 같은 기준).
async function aiDelegationTargetConversationDeleted(delegation) {
  const conversationId = delegation?.targetConversationId
  if (!conversationId) return false
  const machineId = delegationTargetMachineId(delegation)
  const state = await readConversationArchiveState({ conversationId, call: (pathname, options) => fetchAionUiOn(machineId, pathname, options) })
  return state.exists === false
}

// 삭제가 확인된 대상 대화의 근거를 위임 기록에 남긴다. 한도 대기 중 격리 작업공간을 가진 위임만 종료·반환 후보가 된다.
async function recordAiDelegationTargetConversationMissing(delegation, source) {
  if (aiDelegationTargetConversationMissing(delegation)) return delegation
  return updateAiDelegation(delegation.id, { targetConversationMissing: {
    conversationId: delegation.targetConversationId, machineId: delegationTargetMachineId(delegation),
    observedAt: new Date().toISOString(), source,
  } })
}

// 대화 연결 삭제에서 Aion 부재가 확인된 대화를 대상으로 한 한도 대기 위임에 근거를 남긴다.
// 처리 중인 위임은 건너뛴다. 기록 실패(저장 지연 포함)는 이미 끝난 연결 삭제 결과를 바꾸지 않고, 상태 다시 확인에서 다시 기록한다.
async function recordRemovedConversationDelegations(conversationId, machineId) {
  for (const delegation of [...aiDelegations.values()]) {
    if (delegation.targetConversationId !== conversationId || delegationTargetMachineId(delegation) !== machineId
      || aiDelegationActions.has(delegation.id) || aiDelegationTargetConversationMissing(delegation)
      || !aiDelegationDeletedTargetReleaseCandidate(delegation, { requireEvidence: false })) continue
    try {
      await recordAiDelegationTargetConversationMissing(delegation, 'conversation-removal')
    } catch (error) {
      console.warn('[AI delegation target missing record failed]', { id: delegation.id, message: String(error?.message ?? error).slice(0, 300) })
    }
  }
}

// 대상 대화가 삭제된 한도 대기 위임의 격리 작업공간을 반환한다.
// 원격 worker는 lease에 실행 흔적(체크포인트·결과 커밋)이 없고 Runner가 기준 커밋 그대로·변경 없음·유휴로 보고할 때만 결과 없이 반환한다.
// 로컬 worker는 기존 보존 반환으로 체크포인트를 참조로 남기고, 미커밋 변경이 있으면 반환하지 않는다.
async function releaseDeletedTargetWorkspace(delegation, scope, note) {
  const leaseId = delegation.workspaceLease.leaseId
  if (!delegation.workspaceLease.ownership && !remoteWorkspacePool.hasLease(leaseId)) {
    // 변경 없는 격리 lease는 서버 시작 복구 등으로 이미 반환(failed-clean)됐을 수 있다. 보존할 것이 없으므로 그 결과로 종료한다.
    const local = localWorkspacePoolManager.state?.leases?.[leaseId]
    if (local?.status === 'cancelled' && local.result?.status === 'failed-clean' && local.jobId === delegation.workspaceLease.jobId
      && local.conversationId === delegation.targetConversationId) return local.result
    return workspacePoolManager.releasePreservedQuarantinedResult(leaseId, scope, { reason: note })
  }
  const lease = remoteWorkspacePool.scoped(leaseId, { mapId: delegation.mapId, cardId: delegation.targetCardId, conversationId: delegation.targetConversationId })
  if (lease.requestId !== delegation.id) throw Object.assign(new Error('반환할 위임과 작업공간 lease의 소유권이 일치하지 않습니다.'), { reasonCode: 'MNP_WORKSPACE_ASSIGNMENT_MISMATCH' })
  try {
    return await remoteWorkspacePool.releaseUnstarted(leaseId, {
      reason: '대상 AI 대화가 삭제되어 변경 없는 격리 작업공간을 결과 없이 반환했습니다.',
      evidence: { kind: 'target-conversation-deleted', delegationId: delegation.id, conversationId: delegation.targetConversationId,
        archiveState: 'missing', note, requestedBy: scope.userId },
    })
  } catch (error) {
    if ((error?.reasonCode ?? error?.code) === 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED') {
      throw Object.assign(new Error('서브 머신 작업공간에 체크포인트·변경이 있거나 Runner 보고가 lease와 맞지 않아 반환하지 않았습니다. 작업공간을 확인한 뒤 다시 시도하세요.'),
        { reasonCode: 'AI_DELEGATION_DELETED_TARGET_WORKSPACE_NOT_CLEAN' })
    }
    throw error
  }
}

async function ensureAiDelegationTargetConversationIdle(delegation) {
  const conversationId = delegation.targetConversationId
  if (!conversationId) return
  let conversation
  try {
    conversation = await fetchAionUiOn(delegationTargetMachineId(delegation), `/api/conversations/${encodeURIComponent(conversationId)}`)
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    // 삭제된 대화는 작업공간에서 실행될 수 없다. 그 밖의 조회 실패는 실행 여부를 알 수 없으므로 반환하지 않는다.
    if (error?.status === 404) return
    throw Object.assign(new Error('대상 AI 대화의 실행 상태를 확인할 수 없어 작업공간을 반환하지 않았습니다. 연결을 확인한 뒤 다시 시도하세요.'), { status: 409, groupProjectError: true })
  }
  if (conversation?.id === conversationId && normalizeAiConversationRuntime(conversationId, conversation).state !== 'idle') {
    throw Object.assign(new Error('대상 AI 대화가 아직 실행 중이라 작업공간을 반환할 수 없습니다. 대화가 끝난 뒤 다시 시도하세요.'), { status: 409, groupProjectError: true })
  }
}

async function ensureAiDelegationTerminalResolutionIdle(delegation, { completedIntegration = false } = {}) {
  const operationId = delegation.state === 'parent-wake-failed'
    ? delegation.wakeOperationId
    : delegation.childOperationId
  if (!operationId) return
  const machineId = delegation.state === 'parent-wake-failed'
    ? delegationParentMachineId(delegation)
    : delegationTargetMachineId(delegation)
  let dispatch
  try {
    dispatch = await fetchAionUiOn(machineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`)
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (error?.status === 404) return
    if (isRunnerOperationRejected(error) && !completedIntegration && delegation.state !== 'parent-wake-failed') {
      return ensureRunnerRejectedTargetConversationIdle(delegation, machineId)
    }
    throw Object.assign(new Error('실행 상태를 확인할 수 없어 위임을 종료하지 않았습니다. 연결을 확인한 뒤 다시 시도하세요.'), { status: 409, groupProjectError: true })
  }
  if (['starting', 'running', 'waiting_resource', 'waiting_resume'].includes(dispatch?.state)) {
    throw Object.assign(new Error('AionUi에 아직 실행 또는 재개 대기 중인 작업이 있어 위임을 종료할 수 없습니다. 해당 대화를 먼저 중지하거나 마무리하세요.'), { status: 409, groupProjectError: true })
  }
  if (completedIntegration && dispatch?.state === 'completed') {
    if (dispatch.conversationId !== delegation.targetConversationId || dispatch.turnId !== delegation.childTurnId) {
      throw Object.assign(new Error('종료된 실행의 대화·턴이 기존 위임과 다릅니다.'), { status: 409, groupProjectError: true })
    }
    return
  }
  if (completedIntegration) throw Object.assign(new Error('기존 통합 대상 실행의 완료 상태를 확인할 수 없어 반환하지 않았습니다.'), { status: 409, groupProjectError: true })
  if (dispatch?.state === 'completed') {
    throw Object.assign(new Error('저장된 기록보다 실행 상태가 앞서 있습니다. 상태 다시 확인 후 처리하세요.'), { status: 409, groupProjectError: true })
  }
}

// Runner가 실행 ID 조회를 거부하면 같은 머신에서 허용되는 대화 상태 조회로 대신 확인한다.
// 대상 대화가 쉬는 상태(idle)로 확인될 때만 종료를 진행한다. 삭제된 대화는 실행될 수 없으므로 통과한다.
async function ensureRunnerRejectedTargetConversationIdle(delegation, machineId) {
  let runtime
  try {
    const conversation = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(delegation.targetConversationId)}`,
      { timeoutMs: 2_500, strictJson: true, singleTarget: true })
    runtime = normalizeAiConversationRuntime(delegation.targetConversationId, conversation)
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (error?.status === 404) return
    throw Object.assign(new Error('서브 머신 Runner가 실행 ID 조회를 거부했고 대상 AI 대화 상태도 확인하지 못해 위임을 종료하지 않았습니다. 연결을 확인한 뒤 다시 시도하세요.'), { status: 409, groupProjectError: true })
  }
  if (runtime.state !== 'idle') {
    throw Object.assign(new Error('대상 AI 대화가 아직 실행 중이거나 상태를 확인할 수 없어 위임을 종료하지 않았습니다. 대화가 끝난 뒤 다시 시도하세요.'), { status: 409, groupProjectError: true })
  }
}

async function settlePendingAiRecovery(delegation, { allowDispatch = false } = {}) {
  const pending = delegation.pendingRecovery
  if (!pending) return null
  let dispatch
  try {
    dispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, { machineId: delegationTargetMachineId(delegation), operationId: pending.operationId, phase: 'recovery' })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    const missingOperation = error?.status === 404 || (error instanceof AiDelegationStatusLookupError && error.cause?.status === 404)
    const rejected = missingOperation ? rejectedOversizedCheckpointRecoveryPatch(delegation) : null
    if (rejected) {
      console.warn('[AI delegation oversized checkpoint recovery]', JSON.stringify({ delegationId: delegation.id, ...rejected.rejectedCheckpointRecovery }))
      return updateAiDelegation(delegation.id, rejected)
    }
    if (!missingOperation || !allowDispatch || (!pending.resultCorrection && !pending.conflictRecovery) || !pending.dispatchBody) throw error
    if (pending.conflictRecovery) {
      const runtime = normalizeAiConversationRuntime(delegation.targetConversationId, await fetchAiConversationRuntime(delegation.targetConversationId))
      if (runtime.state !== 'idle') throw aiDelegationDispatchError('통합 복구 대화가 실행 중이므로 재전달하지 않습니다.', 409)
      await verifyIntegrationConflictRecoverySource(delegation)
      await workspacePoolManager.resumeIntegrationConflict(pending.workspaceLease.leaseId, {
        mapId: delegation.mapId, cardId: delegation.targetCardId, conversationId: delegation.targetConversationId,
        expectedLease: pending.workspaceLease,
      })
    } else await workspacePoolManager.prepareIntegrationResultCorrection(pending.workspaceLease.leaseId, {
        mapId: delegation.mapId, cardId: delegation.targetCardId, conversationId: delegation.targetConversationId,
        expectedLease: pending.workspaceLease, operationId: pending.operationId, instructionHash: delegation.resultCorrection.instructionHash,
      })
    // 저장 후 POST 전에 중단되었거나 응답이 유실된 요청은 동일 operation·전문으로만 재전달한다.
    dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation), '/api/internal/external-conversation-dispatches', {
      method: 'POST', timeoutMs: 30_000, body: pending.dispatchBody,
    })
  }
  const knownState = ['starting', 'running', 'waiting_resource', 'waiting_resume', 'recovery_required', 'completed', 'failed'].includes(dispatch.state)
  if (dispatch.conversationId !== delegation.targetConversationId || !aiDelegationWorkspaceLeaseMatches(pending.workspaceLease ?? null, dispatch.workspaceLease ?? null)
    || ((pending.resultCorrection || pending.conflictRecovery) && (dispatch.operationId !== pending.operationId || !knownState))) {
    if (pending.resultCorrection) {
      const workspaceResult = await workspacePoolManager.quarantine(pending.workspaceLease.leaseId, '저장된 결과 정정 요청과 실제 dispatch가 일치하지 않습니다.')
      await updateAiDelegation(delegation.id, { state: 'recovery-required', pendingRecovery: null, workspaceResult,
        resultCorrection: { ...delegation.resultCorrection, phase: 'held' } })
    }
    throw aiDelegationDispatchError('복구 실행의 operation·대화·작업공간·상태가 저장된 요청과 일치하지 않습니다.', 409)
  }
  if (!knownState) throw aiDelegationDispatchError('복구 실행 상태를 아직 확인할 수 없습니다.', 409)
  if (!pending.resultCorrection && aiDelegationBusyDispatchRejected(dispatch, delegation.targetConversationId, pending.operationId)) {
    return updateAiDelegation(delegation.id, rejectedAiDelegationRecoveryPatch(delegation, pending, dispatch))
  }
  const now = new Date().toISOString()
  const runtime = pending.integrationRecovery ? { state: integrationDelegationState(dispatch.state), integrationOperationId: pending.operationId, integrationTurnId: dispatch.turnId ?? null } : {
    ...initialAiDelegationRuntime(dispatch, now), childOperationId: pending.operationId,
    // 응답 유실 동안 끝났어도 일반 완료 경로에서 하위 업무와 체크포인트를 검증한다.
    ...(['completed', 'failed'].includes(dispatch.state) ? { state: 'starting' } : {}),
    childStatus: dispatch.state === 'waiting_resume' ? 'interrupted' : null,
    ...(pending.resultCorrection ? { childCompletedAt: null } : {}),
    childError: dispatch.errorMessage ?? null,
    childResultSnapshot: null, childResultHash: null, childResultTurnId: null,
    childResultCapturedAt: null, childResultCaptureAttemptedAt: null,
    reportReceipt: null, reportWaitReason: null,
    parentWakeRetry: null, parentRuntimeObservation: null,
    reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
    reportResultTurnId: null, reportPreparedAt: null,
    workspaceResult: null, workspaceError: null,
  }
  return updateAiDelegation(delegation.id, {
    ...runtime, pendingRecovery: null, recoveryWorkspaceLease: null, recoveryAttempt: pending.attempt, recoveryOperationId: pending.operationId,
    ...(pending.resultCorrection ? { resultCorrection: { ...delegation.resultCorrection, phase: 'dispatched' } } : {}),
    recoverySourceState: pending.sourceState, workspaceLease: pending.workspaceLease,
    recoveryDispatchError: null, recoveryDispatchRejection: null, parentError: null, parentDispatchState: null, completedAt: null,
  })
}

async function refreshSuspendedAiDelegation(delegation) {
  if (delegation.pendingRecovery) return settlePendingAiRecovery(delegation)
  if (['completed', 'superseded', 'closed'].includes(delegation.state)) return delegation
  const rejectedRecovery = aiDelegationBusyRecoveryOperation(delegation)
  if (delegation.recoveryDispatchRejection && rejectedRecovery) {
    const dispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, {
      machineId: delegationTargetMachineId(delegation), operationId: rejectedRecovery, phase: 'recovery',
    })
    if (!aiDelegationBusyDispatchRejected(dispatch, delegation.targetConversationId, rejectedRecovery)
      || !aiDelegationWorkspaceLeaseMatches(delegation.workspaceLease ?? null, dispatch.workspaceLease ?? null)) {
      throw aiDelegationDispatchError('거절된 복구 요청의 기존 실행·대화·lease를 확인하지 못했습니다.', 409)
    }
    // 원 operation의 과거 실패를 다시 적용하거나 수동 작업의 최신 답변을 캡처하지 않는다.
    return delegation
  }
  const delivered = aiDelegationStoredReportDeliveryPatch(delegation)
  if (delivered) return updateAiDelegation(delegation.id, delivered)
  // 하위 실행이 이미 끝난 보고 대기를 과거 child operation 조회 실패로 막지 않는다.
  if (delegation.state === 'waiting-parent') return delegation
  // 실행 요청을 보내지 않는다. 같은 operation의 확인된 상태만 반영한다.
  const reportOnly = aiDelegationSucceeded(delegation) && ['waking-parent', 'parent-wake-failed'].includes(delegation.state)
  const operationId = reportOnly ? delegation.wakeOperationId : delegation.childOperationId
  if (!operationId) return delegation
  const status = await readAiDelegationDispatchStatus(fetchAionUiOn, {
    machineId: reportOnly ? delegationParentMachineId(delegation) : delegationTargetMachineId(delegation),
    operationId, phase: reportOnly ? 'report' : 'child',
  })
  const expectedConversation = reportOnly ? delegation.parentConversationId : delegation.targetConversationId
  if (status.conversationId && status.conversationId !== expectedConversation) throw aiDelegationDispatchError('실행 대화가 위임 기록과 일치하지 않습니다.', 409)
  if (reportOnly) {
    const received = aiDelegationDeliveredReportPatch(delegation, status)
    if (received) return updateAiDelegation(delegation.id, received)
    if (status.state !== 'completed') return delegation
    throw aiDelegationDispatchError('기존 결과 전달의 대화·실행 턴·해시 근거를 확인하지 못했습니다. 수신 완료로 변경하지 않았습니다.', 409, 'REPORT_DELIVERY_UNVERIFIED')
  }
  if (!['waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity', 'parent-wake-failed', 'failed'].includes(delegation.state)) return delegation
  const limitState = aiDelegationLimitState({ ...delegation, childStatus: status.state, childError: status.errorMessage ?? null })
  if (limitState) {
    // 새 사용량 중단의 worker만 한 번 안전하게 보존한다. 이후에는 상태 조회만 한다.
    const workspace = delegation.workspaceLease?.leaseId && !delegation.workspaceResult
      ? await finalizeDelegationWorkspace(delegation, 'failed', status.errorMessage)
      : { result: delegation.workspaceResult, error: delegation.workspaceError }
    return updateAiDelegation(delegation.id, { state: limitState, childStatus: 'failed', childError: status.errorMessage ?? delegation.childError, workspaceResult: workspace.result, workspaceError: workspace.error })
  }
  // 격리 worker를 조회만으로 재활성화하거나 성공 처리하지 않는다.
  if (delegation.workspaceResult?.status === 'quarantined') return delegation
  if (['starting', 'running', 'waiting_resource', 'waiting_resume', 'recovery_required'].includes(status.state)) {
    return updateAiDelegation(delegation.id, {
      ...initialAiDelegationRuntime(status), childError: status.errorMessage ?? null,
      childStatus: status.state === 'waiting_resume' ? 'interrupted' : null,
      parentError: null, parentDispatchState: null, completedAt: null,
      childResultSnapshot: null, childResultHash: null, childResultTurnId: null,
      childResultCapturedAt: null, childResultCaptureAttemptedAt: null,
      reportReceipt: null, reportWaitReason: null,
      reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
      reportResultTurnId: null, reportPreparedAt: null,
      attemptHistory: aiDelegationAttemptHistory(delegation, '같은 실행의 재개 확인'),
      parentWakeRetry: null, parentRuntimeObservation: null,
    })
  }
  if (status.state === 'completed' && !delegation.workspaceLease?.leaseId) {
    const workPending = await documentCoordinationPending(delegation)
    const updated = await updateAiDelegation(delegation.id, {
      state: workPending ? 'waiting-document-work' : 'parent-wake-failed', childStatus: 'completed', childError: null,
      childCompletedAt: delegation.childCompletedAt ?? new Date().toISOString(),
      reportApprovalRequired: true,
      parentDispatchState: 'not-sent', parentError: null, childTurnId: status.turnId ?? delegation.childTurnId,
      childResultSnapshot: null, childResultHash: null, childResultTurnId: null,
      childResultCapturedAt: null, childResultCaptureAttemptedAt: null,
      reportReceipt: null, reportWaitReason: null,
      reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
      reportResultTurnId: null, reportPreparedAt: null,
      attemptHistory: aiDelegationAttemptHistory(delegation, '같은 실행 완료 확인 · 결과 전달은 사용자 요청 대기'),
      parentWakeRetry: null, parentRuntimeObservation: null,
    })
    return workPending ? updated : captureAiDelegationChildResult(updated)
  }
  return delegation
}

function pendingDocumentCoordinationDelegations(delegation) {
  if (!delegation?.coordinationOnly) return []
  return [...aiDelegations.values()].filter((item) =>
    item.parentConversationId === delegation.targetConversationId
    && aiDelegationWorkPending(item))
}

function canFinalizeDocumentCoordination(delegation) {
  if (!delegation?.coordinationOnly || delegation.workspaceLease?.leaseId) return false
  if (delegation.state === 'waiting-document-work') return true
  // 구버전 waiting-document-work가 재시작 뒤 과거 operation 404로 recovery-required에
  // 후퇴했더라도 당시 캡처한 결과가 있으면 사용자 확인으로 조정 실행만 종료할 수 있다.
  return delegation.state === 'recovery-required' && Boolean(delegation.childResultHash)
}

async function documentCoordinationPending(delegation) {
  if (!delegation.coordinationOnly) return false
  // 사용자가 미완료 카드와 하위 위임을 보존한 채 조정 실행만 명시적으로 끝낸 경우에는
  // 이후 폴링에서도 다시 waiting-document-work로 되돌리지 않는다.
  if (delegation.coordinationFinalizedAt) return false
  if (pendingDocumentCoordinationDelegations(delegation).length > 0) return true
  const conversation = await fetchAiConversationRuntime(delegation.targetConversationId)
  return normalizeAiConversationRuntime(delegation.targetConversationId, conversation).state !== 'idle'
}

function integrationCleanWaitKey(delegation) {
  return createHash('sha256').update(JSON.stringify({
    id: delegation?.id,
    startedAt: delegation?.integrationCleanWaitStartedAt,
  })).digest('hex').slice(0, 16)
}

function integrationCleanWaitMessage(delegation) {
  const paths = Array.isArray(delegation?.integrationCleanTrackedChanges)
    ? delegation.integrationCleanTrackedChanges
    : []
  const pathSummary = paths.length > 0
    ? ` 차단 파일: ${paths.slice(0, 3).join(', ')}${paths.length > 3 ? ` 외 ${paths.length - 3}건` : ''}`
    : ''
  return `통합 작업공간의 커밋되지 않은 추적 변경 때문에 하위 AI 전문을 아직 전달하지 않았습니다. 변경이 정리되면 같은 위임을 자동 시작합니다.${pathSummary}`
}

function parentIntegrationCleanWaitInstruction(delegation, conversationDisplayLabel = delegation.targetConversationId) {
  const paths = Array.isArray(delegation?.integrationCleanTrackedChanges)
    ? delegation.integrationCleanTrackedChanges
    : []
  const pathList = paths.length > 0
    ? paths.map((item) => `- ${item}`).join('\n')
    : '- 파일 목록을 확인하지 못했습니다.'
  return `# MindNProgress 하위 AI 위임 시작 대기

하위 카드 위임은 접수됐지만 통합 작업공간에 커밋되지 않은 추적 변경이 있어 하위 AI 대화에는 아직 전문을 전달하지 않았습니다.

- 위임 ID: ${delegation.id}
- 하위 카드: ${delegation.targetCardLabel} (${delegation.targetCardId})
- 대상 대화: ${conversationDisplayLabel}
- 상태: waiting-integration-clean

## 차단 중인 추적 파일

${pathList}

이 상태는 실패나 완료가 아니며 같은 위임이 유지됩니다. 같은 작업을 다시 위임하지 마세요. 사용자가 변경을 커밋하거나 안전하게 정리해 통합 작업공간이 깨끗해지면 MindNProgress가 같은 위임을 자동 시작합니다. 현재 상태가 이미 달라졌을 수 있으므로 필요하면 mindnprogress_list_ai_delegations로 다시 확인하고, 사용자에게는 하위 AI에 전문이 아직 전달되지 않았다는 사실과 필요한 조치만 알리세요.`
}

async function processAiDelegationIntegrationCleanWaitNotice(originalDelegation) {
  let delegation = originalDelegation
  const waitKey = integrationCleanWaitKey(delegation)
  try {
    delegation = await ensureAiDelegationNotification(delegation, {
      kind: 'integrationCleanWait',
      dedupeKey: `ai-delegation-integration-clean:${delegation.id}:${waitKey}`,
      message: integrationCleanWaitMessage(delegation),
    })
  } catch (error) {
    console.warn('[AI delegation integration clean editor notification]', error)
  }

  if (delegation.integrationCleanWakeKey === waitKey
    && delegation.integrationCleanWakeDeliveredAt) return
  if (delegation.integrationCleanWakeKey === waitKey && delegation.integrationCleanWakeOperationId) {
    try {
      const status = await fetchAionUiOn(delegationParentMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.integrationCleanWakeOperationId)}`)
      if (['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(status.state)) {
        await updateAiDelegation(delegation.id, {
          integrationCleanWakeState: status.state,
          integrationCleanWakeTurnId: status.turnId ?? delegation.integrationCleanWakeTurnId ?? null,
          integrationCleanWakeError: status.errorMessage ?? null,
        })
        return
      }
      await updateAiDelegation(delegation.id, {
        integrationCleanWakeState: status.state,
        integrationCleanWakeTurnId: status.turnId ?? delegation.integrationCleanWakeTurnId ?? null,
        integrationCleanWakeError: status.errorMessage ?? null,
        integrationCleanWakeDeliveredAt: status.state === 'completed' ? new Date().toISOString() : null,
        integrationCleanWakeFailedAt: status.state === 'completed' ? null : new Date().toISOString(),
      })
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      await updateAiDelegation(delegation.id, {
        integrationCleanWakeState: 'unavailable',
        integrationCleanWakeError: error?.message ?? String(error),
        integrationCleanWakeFailedAt: new Date().toISOString(),
      })
    }
    return
  }

  const anotherParentWakeInProgress = [...aiDelegations.values()].some((candidate) =>
    candidate.id !== delegation.id
    && candidate.parentConversationId === delegation.parentConversationId
    && (candidate.state === 'waking-parent'
      || ['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(candidate.recoveryWakeState)
      || ['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(candidate.integrationCleanWakeState)))
  if (anotherParentWakeInProgress) return
  const parent = await fetchAiConversationRuntime(delegation.parentConversationId)
  const runtime = normalizeAiConversationRuntime(delegation.parentConversationId, parent)
  if (runtime.state !== 'idle') return
  const targetConversationDisplay = await resolveAiConversationSource(
    delegation.targetConversationId,
    delegationTargetMachineId(delegation),
    delegationParentMachineId(delegation),
  )

  const attempt = Number(delegation.integrationCleanWakeAttempt ?? 0) + 1
  const operationId = boundedAionOperationId(delegation.id, `integration-clean-notice-${attempt}`)
  const response = await fetchAionUiOn(delegationParentMachineId(delegation), '/api/internal/external-conversation-dispatches', {
    method: 'POST',
    body: {
      operationId,
      actorConversationId: delegation.parentConversationId,
      strategy: 'resume',
      targetConversationId: delegation.parentConversationId,
      instruction: prependAiConversationSource(
        parentIntegrationCleanWaitInstruction(delegation, targetConversationDisplay.displayLabel), 'report', targetConversationDisplay,
      ),
    },
  })
  await updateAiDelegation(delegation.id, {
    integrationCleanWakeKey: waitKey,
    integrationCleanWakeOperationId: operationId,
    integrationCleanWakeAttempt: attempt,
    integrationCleanWakeState: response.state,
    integrationCleanWakeTurnId: response.turnId ?? null,
    integrationCleanWakeError: null,
    integrationCleanWakeStartedAt: new Date().toISOString(),
    integrationCleanWakeDeliveredAt: null,
    integrationCleanWakeFailedAt: null,
  })
}

async function processAiDelegationRecoveryNotice(originalDelegation) {
  let delegation = originalDelegation
  const recoveryKey = aiDelegationRecoveryKey(delegation)
  try {
    delegation = await ensureAiDelegationNotification(delegation, {
      kind: 'recovery',
      dedupeKey: `ai-delegation-recovery:${delegation.id}:${createHash('sha256').update(recoveryKey).digest('hex').slice(0, 16)}`,
      message: `하위 AI 작업이 완료 보고 전에 복구 필요 상태가 되었습니다. 기존 위임을 확인해 복구해 주세요. (${delegation.integrationError ?? delegation.childError ?? delegation.workspaceError ?? delegation.state})`,
    })
  } catch (error) {
    console.warn('[AI delegation editor recovery notification]', error)
  }

  if (delegation.recoveryWakeKey === recoveryKey
    && (delegation.recoveryWakeDeliveredAt || delegation.recoveryWakeFailedAt)) return
  if (delegation.recoveryWakeKey === recoveryKey && delegation.recoveryWakeOperationId) {
    try {
      const status = await fetchAionUiOn(delegationParentMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.recoveryWakeOperationId)}`)
      if (['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(status.state)) {
        await updateAiDelegation(delegation.id, {
          recoveryWakeState: status.state,
          recoveryWakeTurnId: status.turnId ?? delegation.recoveryWakeTurnId ?? null,
          recoveryWakeError: status.errorMessage ?? null,
        })
        return
      }
      await updateAiDelegation(delegation.id, {
        recoveryWakeState: status.state,
        recoveryWakeTurnId: status.turnId ?? delegation.recoveryWakeTurnId ?? null,
        recoveryWakeError: status.errorMessage ?? null,
        recoveryWakeDeliveredAt: status.state === 'completed' ? new Date().toISOString() : null,
        recoveryWakeFailedAt: status.state === 'completed' ? null : new Date().toISOString(),
      })
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      await updateAiDelegation(delegation.id, {
        recoveryWakeState: 'unavailable',
        recoveryWakeError: error?.message ?? String(error),
        recoveryWakeFailedAt: new Date().toISOString(),
      })
    }
    return
  }

  delegation = await captureAiDelegationChildResult(delegation)

  const anotherParentWakeInProgress = [...aiDelegations.values()].some((candidate) =>
    candidate.id !== delegation.id
    && candidate.parentConversationId === delegation.parentConversationId
    && (candidate.state === 'waking-parent'
      || ['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(candidate.recoveryWakeState)))
  if (anotherParentWakeInProgress) return
  const parent = await fetchAiConversationRuntime(delegation.parentConversationId)
  const runtime = normalizeAiConversationRuntime(delegation.parentConversationId, parent)
  if (runtime.state !== 'idle') return
  const targetConversationDisplay = await resolveAiConversationSource(
    delegation.targetConversationId,
    delegationTargetMachineId(delegation),
    delegationParentMachineId(delegation),
  )

  const recoveryWakeAttempt = Number(delegation.recoveryWakeAttempt ?? 0) + 1
  const operationId = boundedAionOperationId(delegation.id, `recovery-notice-${recoveryWakeAttempt}`)
  const response = await fetchAionUiOn(delegationParentMachineId(delegation), '/api/internal/external-conversation-dispatches', {
    method: 'POST',
    body: {
      operationId,
      actorConversationId: delegation.parentConversationId,
      strategy: 'resume',
      targetConversationId: delegation.parentConversationId,
      instruction: prependAiConversationSource(
        parentRecoveryInstruction(delegation, targetConversationDisplay.displayLabel), 'report', targetConversationDisplay,
      ),
    },
  })
  await updateAiDelegation(delegation.id, {
    recoveryWakeKey: recoveryKey,
    recoveryWakeOperationId: operationId,
    recoveryWakeAttempt,
    recoveryWakeState: response.state,
    recoveryWakeTurnId: response.turnId ?? null,
    recoveryWakeError: null,
    recoveryWakeStartedAt: new Date().toISOString(),
    recoveryWakeDeliveredAt: null,
    recoveryWakeFailedAt: null,
  })
}

async function finalizeDelegationWorkspace(delegation, childStatus, childError) {
  if (!delegation.workspaceLease?.leaseId) return { result: null, error: null }
  try {
    const result = await workspacePoolManager.finalize(delegation.workspaceLease.leaseId, {
      childStatus,
      childError,
      operationId: delegation.childOperationId,
    })
    return { result, error: null }
  } catch (error) {
    const remoteLease = remoteWorkspacePool.state?.leases[delegation.workspaceLease.leaseId]
    if (remoteLease?.status === 'release-pending') return { result: remoteLease.result, error: null }
    if (remoteLease) return { result: await remoteWorkspacePool.quarantine(remoteLease.leaseId, error.message), error: null }
    if (error instanceof WorkspacePoolIntegrationError) {
      return { result: error.details ?? null, error: error.message }
    }
    return { result: null, error: error?.message ?? String(error) }
  }
}

async function completeDelegationWorkspaceConflict(delegation, childStatus, childError) {
  if (!delegation.workspaceLease?.leaseId) return { result: null, error: null }
  try {
    const result = await workspacePoolManager.completeConflictResolution(delegation.workspaceLease.leaseId, {
      childStatus,
      childError,
    })
    return { result, error: null }
  } catch (error) {
    if (error instanceof WorkspacePoolIntegrationError) {
      return { result: error.details ?? null, error: error.message }
    }
    return { result: null, error: error?.message ?? String(error) }
  }
}

function integrationDelegationState(state) {
  if (state === 'waiting_resource') return 'integration-waiting-resource'
  if (state === 'waiting_resume') return 'integration-waiting-resume'
  if (state === 'running') return 'integration-running'
  return 'integration-starting'
}

function boundedAionOperationId(base, suffix) {
  const candidate = `${base}-${suffix}`
  if (candidate.length <= 128) return candidate
  const digest = createHash('sha256').update(candidate).digest('hex').slice(0, 16)
  const tail = `-${suffix}-${digest}`
  return `${String(base).slice(0, 128 - tail.length)}${tail}`
}

async function verifyIntegrationConflictRecoverySource(delegation) {
  if (!delegation.integrationOperationId || !delegation.integrationTurnId) {
    throw aiDelegationDispatchError('중단된 통합 실행과 턴을 확인할 수 없습니다.', 409)
  }
  const dispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, {
    machineId: delegationTargetMachineId(delegation), operationId: delegation.integrationOperationId, phase: 'integration',
  })
  if (dispatch.operationId !== delegation.integrationOperationId || dispatch.turnId !== delegation.integrationTurnId
    || dispatch.conversationId !== delegation.targetConversationId
    || !['recovery_required', 'waiting_resume', 'failed'].includes(dispatch.state)
    || !aiDelegationWorkspaceLeaseMatches(delegation.workspaceLease, dispatch.workspaceLease)) {
    throw aiDelegationDispatchError('중단된 통합 실행의 대화·턴·lease 또는 종료 상태가 일치하지 않습니다.', 409)
  }
}

function workspaceConflictInstruction(delegation, workspaceResult) {
  const files = Array.isArray(workspaceResult?.unmergedFiles) && workspaceResult.unmergedFiles.length > 0
    ? workspaceResult.unmergedFiles.map((file) => `- ${file}`).join('\n')
    : '- Git 상태에서 충돌 파일을 직접 확인하세요.'
  return `# MindNProgress 통합 충돌 해결 요청

앞서 완료한 하위 카드 작업을 최신 main 기준 통합 브랜치에 적용하는 중 충돌이 발생했습니다. 같은 작업 맥락을 유지한 채 할당된 worker에서만 충돌을 해결하고 최종 검증까지 완료하세요.

- 하위 카드: ${delegation.targetCardLabel} (${delegation.targetCardId})
- workspaceId: ${delegation.workspaceLease.workspaceId}
- jobId: ${delegation.workspaceLease.jobId}
- leaseId: ${delegation.workspaceLease.leaseId}
- projectRoot: ${delegation.workspaceLease.projectRoot}
- 통합 브랜치: ${workspaceResult.integrationBranch}
- 통합 기준 커밋: ${workspaceResult.integrationBaseCommit}
- 충돌 해결 회차: ${workspaceResult.conflictRound}

## 충돌 파일

${files}

먼저 실제 Git 상태를 확인하세요. 위 목록은 중단 전 기록이므로 충돌이 이미 해결·커밋되고 cherry-pick이 끝났다면 다시 적용하지 말고 현재 후보의 최종 검증만 수행하세요. 진행 중인 cherry-pick이 있다면 요구사항과 기존 구현 의도를 함께 대조하여 충돌을 해결하고, 해결한 파일만 stage한 뒤 모든 cherry-pick이 끝날 때까지 \`git cherry-pick --continue\`를 수행하세요. 이 통합 과정에 필요한 보완 변경은 허용하지만 다른 등록 작업공간이나 main을 직접 수정하지 말고, 브랜치를 바꾸거나 lease를 해제하지 마세요. 관련 검증을 실행한 뒤 해결 내용과 검증 결과를 최종 응답으로 보고하세요. 해결할 수 없다면 임의 선택하지 말고 충돌한 의도와 필요한 판단을 구체적으로 보고하세요.`
}

async function startWorkspaceCheckpointResolution(delegation, workspaceResult) {
  const operationId = boundedAionOperationId(delegation.id, `checkpoint-${workspaceResult.checkpointRound}`)
  let dispatch = null
  try {
    dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation), '/api/internal/external-conversation-dispatches', {
      method: 'POST',
      timeoutMs: 30_000,
      body: {
        operationId,
        actorConversationId: delegation.parentConversationId,
        strategy: 'resume',
        targetConversationId: delegation.targetConversationId,
        workspaceLease: delegation.workspaceLease,
        instruction: prependAiConversationSource(workspaceCheckpointInstruction(delegation, workspaceResult), 'delegation',
          await resolveAiConversationSource(delegation.parentConversationId, delegationParentMachineId(delegation), delegationTargetMachineId(delegation))),
      },
    })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    dispatch = await retryDispatchStatus(() => fetchAionUiOn(delegationTargetMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`), runtimeLifecycle.signal)
    if (!dispatch) {
      const reason = `체크포인트 보완 요청을 AionUi에 전달하지 못했습니다: ${error?.message ?? String(error)}`
      return updateAiDelegation(delegation.id, {
        state: 'integration-recovery-required',
        workspaceResult,
        workspaceError: null,
        integrationOperationId: operationId,
        integrationStatus: 'dispatch-unavailable',
        integrationError: reason,
        recoveryRequiredAt: new Date().toISOString(),
      })
    }
  }

  return updateAiDelegation(delegation.id, {
    state: integrationDelegationState(dispatch.state),
    workspaceResult,
    workspaceError: null,
    integrationOperationId: operationId,
    integrationTurnId: dispatch.turnId ?? null,
    integrationStartedAt: new Date().toISOString(),
  })
}

async function startWorkspaceConflictResolution(delegation, workspaceResult) {
  const operationId = boundedAionOperationId(delegation.id, `integrate-${workspaceResult.conflictRound}`)
  let dispatch = null
  try {
    dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation), '/api/internal/external-conversation-dispatches', {
      method: 'POST',
      timeoutMs: 30_000,
      body: {
        operationId,
        actorConversationId: delegation.parentConversationId,
        strategy: 'resume',
        targetConversationId: delegation.targetConversationId,
        workspaceLease: delegation.workspaceLease,
        instruction: prependAiConversationSource(workspaceConflictInstruction(delegation, workspaceResult), 'delegation',
          await resolveAiConversationSource(delegation.parentConversationId, delegationParentMachineId(delegation), delegationTargetMachineId(delegation))),
      },
    })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    dispatch = await retryDispatchStatus(() => fetchAionUiOn(delegationTargetMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`), runtimeLifecycle.signal)
    if (!dispatch) {
      const reason = `통합 충돌 해결 요청을 AionUi에 전달하지 못했습니다: ${error?.message ?? String(error)}`
      return updateAiDelegation(delegation.id, {
        state: 'integration-recovery-required',
        workspaceResult,
        workspaceError: null,
        integrationOperationId: operationId,
        integrationStatus: 'dispatch-unavailable',
        integrationError: reason,
        recoveryRequiredAt: new Date().toISOString(),
      })
    }
  }

  return updateAiDelegation(delegation.id, {
    state: integrationDelegationState(dispatch.state),
    workspaceResult,
    workspaceError: null,
    integrationOperationId: operationId,
    integrationTurnId: dispatch.turnId ?? null,
    integrationStartedAt: new Date().toISOString(),
  })
}

async function advanceWorkspaceIntegration(delegation, workspace) {
  if (delegation.workspaceLease?.ownership && workspace.result?.status === 'quarantined') {
    clearAiDelegationWaitPoll(delegation.id)
    await updateAiDelegation(delegation.id, { state: 'integration-recovery-required', workspaceResult: workspace.result,
      workspaceError: workspace.result.reason, integrationError: workspace.result.reason, recoveryRequiredAt: new Date().toISOString() })
    return true
  }
  if (workspace.result?.status === 'result-correction-held') {
    await updateAiDelegation(delegation.id, { state: 'recovery-required', workspaceResult: workspace.result,
      workspaceError: workspace.result.error, resultCorrection: { ...delegation.resultCorrection, phase: 'held' } })
    return true
  }
  if (workspace.result?.status === 'waiting-integration') {
    const waiting = await updateAiDelegation(delegation.id, {
      state: 'waiting-integration',
      workspaceResult: workspace.result,
      workspaceError: null,
    })
    scheduleAiDelegationWaitPoll(waiting)
    return true
  }
  if (workspace.result?.status === 'awaiting-conflict-resolution') {
    clearAiDelegationWaitPoll(delegation.id)
    await startWorkspaceConflictResolution(delegation, workspace.result)
    return true
  }
  if (workspace.result?.status === 'checkpoint-required') {
    clearAiDelegationWaitPoll(delegation.id)
    let notifiedDelegation = delegation
    try {
      notifiedDelegation = await ensureCheckpointRequiredNotification(delegation, workspace.result)
    } catch (error) {
      console.warn('[AI delegation checkpoint notification]', error)
    }
    await startWorkspaceCheckpointResolution(notifiedDelegation, workspace.result)
    return true
  }
  clearAiDelegationWaitPoll(delegation.id)
  return false
}

function clearAiDelegationWaitPoll(delegationId) {
  aiDelegationWaitPolls.delete(String(delegationId ?? ''))
}

function scheduleAiDelegationWaitPoll(delegation, now = Date.now()) {
  if (!delegation?.id) return
  aiDelegationWaitPolls.set(
    delegation.id,
    nextAiDelegationWaitPoll(aiDelegationWaitPolls.get(delegation.id), delegation, now),
  )
}

async function drainWaitingWorkspaceDelegations() {
  // 접수 이후 거부된 작업은 상위 보고를 거쳐 실패로 종결한다. 하위 실행은 재시도하지 않는다.
  const updateQueuedAiDelegation = (id, updates) => updateAiDelegation(id, queuedDelegationFailureReportPatch(updates))
  const waiting = [...aiDelegations.values()]
    .filter((delegation) => ['waiting-workspace', 'waiting-integration-clean'].includes(delegation.state))
    .sort((first, second) => String(first.createdAt).localeCompare(String(second.createdAt)))
  const waitingIds = new Set([...aiDelegations.values()]
    .filter((delegation) => [
      'waiting-workspace',
      'waiting-integration-clean',
      'waiting-integration',
      'waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity',
    ].includes(delegation.state) || delegation.pendingRecovery)
    .map((delegation) => delegation.id))
  for (const delegationId of aiDelegationWaitPolls.keys()) {
    if (!waitingIds.has(delegationId)) aiDelegationWaitPolls.delete(delegationId)
  }
  let integrationDirtyThisTick = null
  for (const queued of waiting) {
    // 종료가 시작되면 다음 대기 위임을 시작하지 않는다. 남은 대기는 다음 기동의 poll이 이어서 처리한다.
    if (runtimeLifecycle.signal.aborted) return
    if (!aiDelegationWaitPollDue(aiDelegationWaitPolls.get(queued.id), queued)) continue
    if (integrationDirtyThisTick) {
      const blocked = await updateQueuedAiDelegation(queued.id, {
        state: 'waiting-integration-clean',
        childStatus: null,
        childError: null,
        workspaceWaitError: integrationDirtyThisTick.message,
        workspaceWaitReasonCode: integrationWorktreeDirtyReasonCode,
        workspaceWaitMessage: `${integrationDirtyThisTick.message} 변경을 정리하면 같은 위임이 자동으로 시작되므로 재위임하지 마세요.`,
        integrationCleanTrackedChanges: integrationDirtyThisTick.trackedChanges,
        integrationCleanWaitStartedAt: queued.integrationCleanWaitStartedAt ?? new Date().toISOString(),
        resource: {
          kind: 'integration_workspace',
          key: workspacePoolManager.publicSnapshot().integrationWorkspaceId,
          projectRoot: queued.pendingWorkspaceHint,
        },
      })
      scheduleAiDelegationWaitPoll(blocked)
      continue
    }
    const map = await readMap(queued.mapId)
    const parentCard = map?.nodes.find((node) => node.id === queued.parentCardId)
    const targetCard = map?.nodes.find((node) => node.id === queued.targetCardId)
    const user = users.find((candidate) => candidate.id === queued.startedBy)
    if (!map || map.trashedAt || !parentCard || !targetCard || !user
      || !isHierarchyDescendant(map, parentCard.id, targetCard.id)
      || !isAiConversationLinked(parentCard.data, queued.parentConversationId)) {
      await updateQueuedAiDelegation(queued.id, {
        state: 'failed',
        childStatus: 'rejected',
        childError: '대기 중 상위 카드, 대상 카드, 편집자 또는 카드 계층이 변경되어 위임을 시작하지 않았습니다.',
        resource: null,
      })
      clearAiDelegationWaitPoll(queued.id)
      continue
    }

    try {
      assertAiDelegationPrimaryUnchanged(targetCard.data, queued.primarySelection)
    } catch (error) {
      await updateQueuedAiDelegation(queued.id, { state: 'failed', childStatus: 'rejected', resource: null,
        failureReasonCode: error.reasonCode, childError: error.message })
      clearAiDelegationWaitPoll(queued.id)
      continue
    }
    let resumedDelegation = queued.resumesDelegationId
      ? aiDelegations.get(queued.resumesDelegationId) ?? null
      : null
    if (queued.strategy === 'resume') {
      if (!isAiConversationLinked(targetCard.data, queued.targetConversationId)) {
        await updateQueuedAiDelegation(queued.id, {
          state: 'failed',
          childStatus: 'rejected',
          childError: '대기 중 대상 카드와 이어갈 AI 대화의 연결이 사라졌습니다.',
          resource: null,
        })
        clearAiDelegationWaitPoll(queued.id)
        continue
      }
      const runtimeSnapshot = await fetchAiConversationRuntimeSnapshot(
        conversationHomeMachineId(queued.targetConversationId),
      )
      const activeRuntime = runtimeSnapshot.available
        ? runtimeSnapshot.runtimes.get(queued.targetConversationId) ?? null
        : null
      if (activeRuntime && activeRuntime.state !== 'idle') {
        const workspaceWaitMessage = `대상 대화가 ${activeRuntime.state} 상태이므로 유휴 상태를 기다리고 있습니다.`
        const blocked = await updateQueuedAiDelegation(queued.id, {
          workspaceWaitError: workspaceWaitMessage,
          workspaceWaitReasonCode: 'AI_DELEGATION_CONVERSATION_BUSY',
          workspaceWaitMessage,
        })
        scheduleAiDelegationWaitPoll(blocked)
        continue
      }
      if (resumedDelegation && resumedDelegation.state !== 'waiting-child-resume') {
        await updateQueuedAiDelegation(queued.id, {
          state: 'failed',
          childStatus: 'rejected',
          childError: '이어받을 이전 위임이 더 이상 재개 대기 상태가 아닙니다.',
          resource: null,
        })
        clearAiDelegationWaitPoll(queued.id)
        continue
      }
    } else {
      resumedDelegation = null
    }

    if (!await aionCoreSupportsWorkspaceLease(queued.targetHomeMachineId)) {
      const workspaceWaitMessage = '현재 AionCore가 작업공간 lease를 지원하지 않아 재기동을 기다리고 있습니다.'
      const blocked = await updateQueuedAiDelegation(queued.id, {
        workspaceWaitError: workspaceWaitMessage,
        workspaceWaitReasonCode: 'AIONCORE_WORKSPACE_LEASE_UNAVAILABLE',
        workspaceWaitMessage,
      })
      scheduleAiDelegationWaitPoll(blocked)
      break
    }
    if (!await aionCoreSupportsExplicitCompletionAfterInterruption(delegationTargetMachineId(queued))) {
      const workspaceWaitMessage = '현재 AionCore가 중단 후 명시적 완료 신호를 지원하지 않아 재기동을 기다리고 있습니다.'
      const blocked = await updateQueuedAiDelegation(queued.id, {
        workspaceWaitError: workspaceWaitMessage,
        workspaceWaitReasonCode: 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE',
        workspaceWaitMessage,
      })
      scheduleAiDelegationWaitPoll(blocked)
      break
    }

    if (queued.strategy === 'resume') {
      try {
        const linked = aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === queued.targetConversationId)
        const conversation = await fetchAiConversationRuntime(queued.targetConversationId, linked)
        const currentModelId = conversation?.extra?.current_model_id || aiConversationLinkFromAionUiConversation(conversation)?.model?.id
          || linked?.model?.id
        if (queued.primarySelection && !delegationRuntimeCandidateMatches(
          queued.resumeRuntimePolicy?.backend ? queued.resumeRuntimePolicy : queued.primarySelection, currentModelId, conversation?.extra?.backend)) {
          await updateQueuedAiDelegation(queued.id, { state: 'failed', childStatus: 'rejected', resource: null,
            failureReasonCode: 'AI_DELEGATION_PRIMARY_MODEL_CHANGED', childError: '대기 중 담당 후보 모델이 변경되었습니다. 최신 후보와 규칙으로 다시 요청해 주세요.' })
          clearAiDelegationWaitPoll(queued.id)
          continue
        }
        const runtime = normalizeAiConversationRuntime(queued.targetConversationId, conversation)
        if (runtime.state !== 'idle') {
          const workspaceWaitMessage = `대상 대화가 ${runtime.state} 상태이므로 유휴 상태를 기다리고 있습니다.`
          const blocked = await updateQueuedAiDelegation(queued.id, {
            workspaceWaitError: workspaceWaitMessage,
            workspaceWaitReasonCode: 'AI_DELEGATION_CONVERSATION_BUSY',
            workspaceWaitMessage,
          })
          scheduleAiDelegationWaitPoll(blocked)
          continue
        }
        if (!queued.resumesDelegationId) {
          const contextHealth = await inspectAiConversationContextHealth(
            queued.targetConversationId,
            conversation,
            delegationTargetMachineId(queued),
            { excludeDelegationId: queued.id },
            aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === queued.targetConversationId)?.model?.id,
          )
          // 요청 때 인정한 포화 예외는 같은 평가(assessmentId)에서만 다시 인정한다.
          const contextDecision = resolveAiConversationContextOverride(contextHealth, queued.contextOverride ?? null)
          if (contextHealth.assessmentId !== queued.conversationAssessmentId || !contextDecision.allowed) {
            await updateQueuedAiDelegation(queued.id, {
              state: 'failed',
              childStatus: 'rejected',
              childError: contextHealth.assessmentId !== queued.conversationAssessmentId
                ? '작업공간 대기 중 대상 대화의 문맥 상태가 변경되었습니다. 최신 후보를 확인해 새 위임을 검토하세요.'
                : contextDecision.message,
              conversationContextHealth: contextHealth,
              resource: null,
            })
            clearAiDelegationWaitPoll(queued.id)
            continue
          }
        }
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        const workspaceWaitMessage = `대상 AionUi 대화 상태를 확인하지 못했습니다: ${error?.message ?? String(error)}`
        const blocked = await updateQueuedAiDelegation(queued.id, {
          workspaceWaitError: workspaceWaitMessage,
          workspaceWaitReasonCode: 'AI_DELEGATION_CONVERSATION_RUNTIME_UNAVAILABLE',
          workspaceWaitMessage,
        })
        scheduleAiDelegationWaitPoll(blocked)
        continue
      }
    }

    const selection = structuredClone(queued.pendingSelection)
    if (queued.strategy === 'new' && isAiDelegationModelBlocked(selection?.model?.id)) {
      await updateQueuedAiDelegation(queued.id, {
        state: 'failed', childStatus: 'rejected', resource: null,
        workspaceWaitReasonCode: 'AI_DELEGATION_MODEL_BLOCKED',
        childError: '공통 모델 정책에서 선택한 모델이 제한되어 대기 중인 위임을 전달하지 않았습니다. 허용 모델로 다시 요청하세요.',
      })
      clearAiDelegationWaitPoll(queued.id)
      continue
    }
    let workspaceLease
    try {
      workspaceLease = resumedDelegation?.workspaceLease?.leaseId
        ? await workspacePoolManager.reuseLease(resumedDelegation.workspaceLease.leaseId, {
            machineId: queued.targetHomeMachineId,
            workspacePoolId: queued.workspacePoolId,
            mapId: map.id,
            cardId: targetCard.id,
            conversationId: queued.targetConversationId,
          })
        : await workspacePoolManager.acquire({
            machineId: queued.targetHomeMachineId,
            requestId: queued.id,
            workspaceHint: queued.pendingWorkspaceHint,
            workspacePoolId: queued.workspacePoolId,
            mapId: map.id,
            cardId: targetCard.id,
            conversationId: queued.strategy === 'resume' ? queued.targetConversationId : '',
            cardLabel: targetCard.data?.label ?? targetCard.id,
          })
    } catch (error) {
      if (error instanceof WorkspacePoolUnavailableError && error.reasonCode === 'CAPACITY_EXHAUSTED') {
        const capacityMessage = '실제 배정 시도 결과 사용 가능한 worker가 없습니다. FIFO 대기열에 보존되었으므로 같은 작업을 다시 위임하지 마세요.'
        const blocked = queued.state === 'waiting-integration-clean'
          ? await updateQueuedAiDelegation(queued.id, {
              state: 'waiting-workspace',
              workspaceWaitError: '사용 가능한 AI 작업공간을 기다리고 있습니다.',
              workspaceWaitReasonCode: 'CAPACITY_EXHAUSTED',
              workspaceWaitMessage: capacityMessage,
              integrationCleanResolvedAt: new Date().toISOString(),
              resource: { kind: 'workspace_pool', key: workspacePoolManager.publicSnapshot().poolId },
            })
          : await updateQueuedAiDelegation(queued.id, {
              workspaceWaitError: '사용 가능한 AI 작업공간을 기다리고 있습니다.',
              workspaceWaitReasonCode: 'CAPACITY_EXHAUSTED',
              workspaceWaitMessage: capacityMessage,
            })
        scheduleAiDelegationWaitPoll(blocked)
        break
      }
      if (error instanceof WorkspacePoolUnavailableError
        && error.reasonCode === integrationStatusRetryReasonCode) {
        const blocked = await updateQueuedAiDelegation(queued.id, {
          workspaceWaitError: error.message,
          workspaceWaitReasonCode: error.reasonCode,
          workspaceWaitMessage: error.message,
        })
        scheduleAiDelegationWaitPoll(blocked)
        break
      }
      if (error instanceof WorkspacePoolUnavailableError
        && error.reasonCode === integrationWorktreeDirtyReasonCode) {
        const trackedChanges = Array.isArray(error.details)
          ? error.details.map((item) => String(item ?? '').trim()).filter(Boolean)
          : []
        integrationDirtyThisTick = { message: error.message, trackedChanges }
        const blocked = await updateQueuedAiDelegation(queued.id, {
          state: 'waiting-integration-clean',
          childStatus: null,
          childError: null,
          workspaceWaitError: error.message,
          workspaceWaitReasonCode: error.reasonCode,
          workspaceWaitMessage: `${error.message} 변경을 정리하면 같은 위임이 자동으로 시작되므로 재위임하지 마세요.`,
          integrationCleanTrackedChanges: trackedChanges,
          integrationCleanWaitStartedAt: queued.integrationCleanWaitStartedAt ?? new Date().toISOString(),
          resource: {
            kind: 'integration_workspace',
            key: workspacePoolManager.publicSnapshot().integrationWorkspaceId,
            projectRoot: queued.pendingWorkspaceHint,
          },
        })
        scheduleAiDelegationWaitPoll(blocked)
        continue
      }
      await updateQueuedAiDelegation(queued.id, {
        state: error.workspaceLease?.ownership ? 'recovery-required' : 'failed',
        childStatus: error.workspaceLease?.ownership ? 'interrupted' : 'rejected',
        ...(error.workspaceLease?.ownership ? { workspaceLease: error.workspaceLease, recoveryRequiredAt: new Date().toISOString() } : {}),
        childError: error?.message ?? String(error),
        workspaceWaitError: error?.message ?? String(error),
        failureReasonCode: error?.reasonCode ?? error?.code ?? 'AI_DELEGATION_WORKSPACE_PREPARATION_FAILED',
        resource: null,
      })
      clearAiDelegationWaitPoll(queued.id)
      continue
    }
    if (!workspaceLease) {
      await updateQueuedAiDelegation(queued.id, {
        state: 'failed',
        childStatus: 'rejected',
        childError: '등록된 AI 작업공간 풀의 lease를 확보하지 못했습니다.',
        resource: null,
      })
      clearAiDelegationWaitPoll(queued.id)
      continue
    }
    selection.workspace = workspaceLease.projectRoot
    const starting = await updateQueuedAiDelegation(queued.id, {
      state: 'starting',
      workspaceLease,
      resource: null,
      workspaceWaitError: null,
      ...(queued.state === 'waiting-integration-clean'
        ? { integrationCleanResolvedAt: new Date().toISOString() }
        : {}),
    })
    clearAiDelegationWaitPoll(queued.id)
    try {
      await dispatchPreparedAiDelegation({
        queuedDelegation: starting,
        id: queued.id,
        requestSignature: queued.requestSignature,
        map,
        parentCard,
        targetCard,
        parentAttribution: {
          conversationId: queued.parentConversationId,
          startedBy: queued.startedBy,
        },
        targetConversationId: queued.targetConversationId,
        strategy: queued.strategy,
        decisionReason: queued.decisionReason,
        sourceRevision: queued.sourceRevision,
        instruction: queued.pendingInstruction,
        selection,
        workspaceLease,
        resumedDelegation,
        user,
        expectsWorkspacePool: true,
        parentHomeMachineId: delegationParentMachineId(queued),
        targetHomeMachineId: delegationTargetMachineId(queued),
      })
    } catch (error) {
      throwIfRuntimeStopping(error, runtimeLifecycle.signal)
      const needsRecovery = ['AI_WORKSPACE_LEASE_MISMATCH', 'AI_WORKSPACE_CONVERSATION_CONFLICT'].includes(error?.code)
      await updateQueuedAiDelegation(queued.id, {
        state: needsRecovery ? 'recovery-required' : 'failed',
        childStatus: needsRecovery ? 'interrupted' : 'rejected',
        childError: error?.message ?? String(error),
        failureReasonCode: error?.reasonCode ?? error?.code ?? 'AI_DELEGATION_START_REJECTED',
        ...(needsRecovery ? { recoveryRequiredAt: new Date().toISOString(), recoveryDetails: error?.details ?? null } : {}),
        ...(error?.workspaceResult ? { workspaceResult: error.workspaceResult } : {}),
        resource: null,
      })
      clearAiDelegationWaitPoll(queued.id)
    }
  }
}

const archiveAiDelegationReport = createAiDelegationReportArchiver({
  update: updateAiDelegation, fetchOn: fetchAionUiOn, capabilities: fetchAionCoreDispatchCapabilities,
  parentMachineId: delegationParentMachineId, instruction: parentWakeInstruction,
})

const processAiParentWake = createAiParentWakeProcessor({
  get: (id) => aiDelegations.get(id), values: () => aiDelegations.values(), update: updateAiDelegation,
  archive: archiveAiDelegationReport, coordinationPending: documentCoordinationPending,
  capabilities: (machineId) => fetchAionUiOn(machineId, '/api/internal/external-conversation-dispatches/capabilities', { timeoutMs: 3_000, strictJson: true, singleTarget: true }),
  parentMachineId: delegationParentMachineId,
  runtime: (conversationId, machineId) => fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}`, { timeoutMs: 2_500, strictJson: true, singleTarget: true }),
  normalizeRuntime: normalizeAiConversationRuntime,
  instruction: parentWakeInstruction, operationId: boundedAionOperationId, fetchOn: fetchAionUiOn,
  signal: runtimeLifecycle.signal,
})

async function pollAiDelegations() {
  if (aiDelegationPollRunning) return
  aiDelegationPollRunning = true
  // 한 주기가 길어지면 어느 위임에서 시간이 걸렸는지 남긴다. 종료 대기 진단의 근거로 쓴다.
  // 주기 요약은 poll이 끝나야 남으므로, 강제 종료되어도 원인이 남도록 오래 걸리는 항목은 진행 중에도 경고한다.
  const pollStartedAt = performance.now()
  let drainMs = 0
  let currentItem = null
  let slowItemTimer = null
  const slowItems = []
  const startItem = (id, state) => {
    const item = { id, state, startedAt: performance.now() }
    currentItem = item
    slowItemTimer = setTimeout(() => {
      if (currentItem !== item) return
      console.warn('[AI delegation poll slow item]', JSON.stringify({ id, state,
        elapsedMs: Math.round(performance.now() - item.startedAt), stopping: runtimeLifecycle.signal.aborted }))
    }, aiDelegationSlowPollLogMs)
    slowItemTimer.unref()
  }
  const finishItem = () => {
    clearTimeout(slowItemTimer)
    if (!currentItem) return
    const elapsedMs = Math.round(performance.now() - currentItem.startedAt)
    if (elapsedMs >= 1_000) slowItems.push({ id: currentItem.id, state: currentItem.state, elapsedMs })
    currentItem = null
  }
  try {
    startItem('drain-waiting-workspace', null)
    await drainWaitingWorkspaceDelegations()
    finishItem()
    drainMs = Math.round(performance.now() - pollStartedAt)
    const active = [...aiDelegations.values()].filter((delegation) =>
      [
        'waiting-integration-clean', 'waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity',
        'starting', 'waiting-resource', 'running', 'waiting-child-resume', 'waiting-document-work',
        'recovery-required',
        'waiting-integration', 'integration-starting', 'integration-waiting-resource',
        'integration-running', 'integration-waiting-resume', 'integration-recovery-required',
        'waiting-parent', 'waking-parent',
      ].includes(delegation.state) || delegation.pendingRecovery || aiDelegationStoredReportDeliveryPatch(delegation)
        || aiDelegationReportArchivePending(delegation) || recoverableLegacyParentWake(delegation))
    for (let delegation of active) {
      finishItem()
      // 종료가 시작되면 진행 중인 위임만 마치고 다음 위임으로 넘어가지 않는다.
      // 남은 위임은 상태가 저장되어 있으므로 다음 기동의 poll이 이어서 처리한다.
      if (runtimeLifecycle.signal.aborted) break
      if (aiDelegationActions.has(delegation.id)) continue
      startItem(delegation.id, delegation.state)
      const remoteLease = remoteWorkspacePool.state?.leases[delegation.workspaceLease?.leaseId]
      if (remoteLease && ['preparing', 'quarantined'].includes(remoteLease.status)
        && ['recovery-required', 'integration-recovery-required'].includes(delegation.state)) continue
      if (delegation.resultCorrection?.phase === 'preparing') continue
      const delivered = aiDelegationStoredReportDeliveryPatch(delegation)
      if (delivered) {
        await updateAiDelegation(delegation.id, delivered)
        continue
      }
      if (delegation.state === 'completed' && aiDelegationReportArchivePending(delegation)) {
        await archiveAiDelegationReport(delegation)
        continue
      }
      if (delegation.pendingRecovery) {
        if (!aiDelegationWaitPollDue(aiDelegationWaitPolls.get(delegation.id), delegation)) continue
        try { await settlePendingAiRecovery(delegation) } catch (shutdownError) {
          throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
          // 같은 operation의 확인 전에는 새 실행을 만들지 않는다.
        }
        scheduleAiDelegationWaitPoll(delegation)
        continue
      }
      if (['waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity'].includes(delegation.state)) {
        if (!aiDelegationWaitPollDue(aiDelegationWaitPolls.get(delegation.id), delegation)) continue
        try { await refreshSuspendedAiDelegation(delegation) } catch (shutdownError) {
          throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
          // 확인 실패 시 보존하고 다음 조회를 기다린다.
        }
        try {
          const current = aiDelegations.get(delegation.id)
          if (['waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity'].includes(current?.state)) await ensureAiDelegationNotification(current, {
            kind: 'limit', dedupeKey: `ai-delegation-limit:${delegation.id}:${delegation.childOperationId ?? delegation.id}`,
            message: current.state === 'waiting-model-capacity'
              ? '선택한 AI 모델의 실행 용량 부족으로 작업이 중단되었습니다. 작업과 변경은 보존되어 있으며, 용량 확보 후 카드 세부 정보의 AI 위임 영역에서 이어갈 수 있습니다.'
              : 'AI 한도로 작업이 중단되었습니다. 작업과 변경은 보존되어 있으며, 한도 해제 후 카드 세부 정보의 AI 위임 영역에서 이어갈 수 있습니다.',
          })
        } catch (error) { console.warn('[AI delegation limit notification]', error) }
        scheduleAiDelegationWaitPoll(delegation)
        continue
      }
      if (delegation.state === 'waiting-integration-clean') {
        try {
          await processAiDelegationIntegrationCleanWaitNotice(delegation)
        } catch (error) {
          console.warn('[AI delegation integration clean notification]', error)
        }
        continue
      }
      if (['recovery-required', 'integration-recovery-required'].includes(delegation.state)) {
        try {
          await processAiDelegationRecoveryNotice(delegation)
        } catch (error) {
          console.warn('[AI delegation recovery notification]', error)
        }
        continue
      }
      if (['starting', 'waiting-resource', 'running', 'waiting-child-resume', 'waiting-document-work'].includes(delegation.state)) {
        try {
          const operationId = delegation.childOperationId ?? delegation.id
          const status = await fetchAionUiOn(delegationTargetMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`)
          if (!await reconcileAiDelegationWorkspaceLeaseStatus(delegation, status, 'poll')) continue
          if (status.state === 'recovery_required') {
            await updateAiDelegation(delegation.id, {
              state: 'recovery-required',
              childStatus: 'interrupted-by-restart',
              childTurnId: status.turnId ?? delegation.childTurnId ?? null,
              childError: status.errorMessage ?? 'AionCore 재시작으로 명시적인 작업 재개가 필요합니다.',
              recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
              resource: null,
            })
            continue
          }
          if (['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(status.state)) {
            await updateAiDelegation(delegation.id, {
              state: status.state === 'waiting_resource'
                ? 'waiting-resource'
                : status.state === 'waiting_resume' ? 'waiting-child-resume' : status.state,
              childStatus: status.state === 'waiting_resume' ? 'interrupted' : delegation.childStatus,
              childTurnId: status.turnId ?? delegation.childTurnId ?? null,
              childError: status.state === 'waiting_resume'
                ? status.errorMessage ?? delegation.childError ?? null
                : delegation.childError,
              resource: status.resource ?? delegation.resource ?? null,
              ...(status.state === 'waiting_resume' && !delegation.childInterruptedAt
                ? { childInterruptedAt: new Date().toISOString() }
                : {}),
              ...(delegation.runnerRejection ? { runnerRejection: null } : {}),
            })
            continue
          }
          const childStatus = status.state
          const childError = status.errorMessage ?? null
          if (!['completed', 'failed'].includes(childStatus)) continue
          if (delegation.resultCorrection && childStatus === 'failed') {
            await updateAiDelegation(delegation.id, { state: 'recovery-required', childStatus, childError,
              childTurnId: status.turnId ?? delegation.childTurnId, recoveryRequiredAt: new Date().toISOString() })
            continue
          }
          const limitState = aiDelegationLimitState({ ...delegation, childStatus, childError })
          if (limitState) {
            const captured = await captureAiDelegationChildResult({
              ...delegation,
              childTurnId: status.turnId ?? delegation.childTurnId ?? null,
            })
            const workspace = await finalizeDelegationWorkspace(captured, childStatus, childError)
            await updateAiDelegation(delegation.id, {
              state: limitState, childStatus, childError, childTurnId: status.turnId ?? delegation.childTurnId,
              workspaceResult: workspace.result, workspaceError: workspace.error,
              attemptHistory: aiDelegationAttemptHistory({ ...captured, childStatus, childError }, '사용량 제한으로 실행 보존'),
            })
            continue
          }
          if (childStatus === 'completed' && await documentCoordinationPending(delegation)) {
            if (delegation.state !== 'waiting-document-work' || delegation.childStatus !== 'completed' || delegation.childError) {
              await updateAiDelegation(delegation.id, {
                state: 'waiting-document-work', childStatus: 'completed', childError: null,
                childTurnId: status.turnId ?? delegation.childTurnId ?? null,
                childCompletedAt: delegation.childCompletedAt ?? new Date().toISOString(),
              })
            }
            continue
          }
          const capturedDelegation = await captureAiDelegationChildResult({
            ...delegation,
            childTurnId: status.turnId ?? delegation.childTurnId ?? null,
          })
          const workspace = await finalizeDelegationWorkspace(capturedDelegation, childStatus, childError)
          if (delegation.resultCorrection && workspace.error && !workspace.result) {
            await updateAiDelegation(delegation.id, { state: 'recovery-required', childStatus, childError: workspace.error,
              recoveryRequiredAt: new Date().toISOString() })
            continue
          }
          const updated = await updateAiDelegation(capturedDelegation.id, {
            childStatus,
            childTurnId: status.turnId ?? delegation.childTurnId ?? null,
            childError: childStatus === 'completed' ? childError : workspace.error ?? childError,
            childCompletedAt: new Date().toISOString(),
            workspaceResult: workspace.result,
            workspaceError: workspace.error,
          })
          if (await advanceWorkspaceIntegration(updated, workspace)) continue
          await updateAiDelegation(delegation.id, {
            state: 'waiting-parent',
          })
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          // Runner 거부는 재시도해도 풀리지 않으므로 위임에 남겨 목록·사용자 종료 판단에 쓴다.
          const runnerRejection = aiDelegationRunnerRejectionPatch(delegation, error, {
            operationId: delegation.childOperationId ?? delegation.id, machineId: delegationTargetMachineId(delegation),
          })
          if (runnerRejection) await updateAiDelegation(delegation.id, runnerRejection)
          if (error?.status !== 404) {
            // 완료 처리 도중의 저장 실패 등을 조용히 넘기면 원인을 알 수 없다. 같은 오류는 바뀔 때만 한 번 남긴다.
            const message = String(error?.message ?? error).slice(0, 300)
            const key = `${delegation.state}:${error?.code ?? ''}:${error?.status ?? ''}:${message}`
            if (aiDelegationPollErrorKeys.get(delegation.id) !== key) {
              aiDelegationPollErrorKeys.set(delegation.id, key)
              console.warn('[AI delegation poll item failed]', { id: delegation.id, state: delegation.state,
                code: error?.code ?? null, status: error?.status ?? null, message })
            }
            continue
          }
          if (delegation.coordinationOnly && delegation.state === 'waiting-document-work') {
            // 이 상태는 같은 child operation의 completed 응답을 이미 관측한 내구 증거다.
            // 재시작 뒤 AionCore가 operation을 잃어도 미완료 실행으로 되돌리지 않는다.
            if (delegation.childStatus !== 'completed' || delegation.childError) {
              await updateAiDelegation(delegation.id, {
                childStatus: 'completed', childError: null,
                childCompletedAt: delegation.childCompletedAt ?? new Date().toISOString(),
              })
            }
            continue
          }
          await updateAiDelegation(delegation.id, {
            state: 'recovery-required',
            childStatus: 'interrupted-by-restart',
            childError: 'AionUi가 위임 실행 상태를 더 이상 보유하지 않습니다. 작업공간을 보존한 채 명시적인 재개가 필요합니다.',
            recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
            resource: null,
          })
        }
        continue
      }

      if (delegation.state === 'waiting-integration') {
        if (!aiDelegationWaitPollDue(aiDelegationWaitPolls.get(delegation.id), delegation)) continue
        const workspace = await finalizeDelegationWorkspace(
          delegation,
          delegation.childStatus ?? 'completed',
          delegation.childError ?? null,
        )
        const updated = await updateAiDelegation(delegation.id, {
          workspaceResult: workspace.result,
          workspaceError: workspace.error,
          childError: delegation.childStatus === 'completed' ? workspace.result?.childError ?? null : workspace.error ?? delegation.childError ?? null,
        })
        if (await advanceWorkspaceIntegration(updated, workspace)) continue
        await updateAiDelegation(delegation.id, { state: 'waiting-parent' })
        continue
      }

      if (['integration-starting', 'integration-waiting-resource', 'integration-running', 'integration-waiting-resume'].includes(delegation.state)) {
        try {
          const status = await fetchAionUiOn(delegationTargetMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.integrationOperationId)}`)
          if (status.state === 'recovery_required') {
            await updateAiDelegation(delegation.id, {
              state: 'integration-recovery-required',
              integrationStatus: 'interrupted-by-restart',
              integrationTurnId: status.turnId ?? delegation.integrationTurnId ?? null,
              integrationError: status.errorMessage ?? 'AionCore 재시작으로 통합 충돌 해결의 명시적인 재개가 필요합니다.',
              recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
              integrationResource: null,
            })
            continue
          }
          if (['starting', 'waiting_resource', 'running', 'waiting_resume'].includes(status.state)) {
            await updateAiDelegation(delegation.id, {
              state: integrationDelegationState(status.state),
              integrationTurnId: status.turnId ?? delegation.integrationTurnId ?? null,
              integrationError: status.state === 'waiting_resume'
                ? status.errorMessage ?? delegation.integrationError ?? null
                : delegation.integrationError,
              integrationResource: status.resource ?? delegation.integrationResource ?? null,
            })
            continue
          }
          const failedIntegration = failedAiIntegrationRecoveryRuntime(status)
          if (failedIntegration) {
            await updateAiDelegation(delegation.id, failedIntegration)
            continue
          }
          const integrationError = status.errorMessage ?? null
          const workspace = delegation.workspaceResult?.status === 'checkpoint-required'
            ? await finalizeDelegationWorkspace(delegation, status.state, integrationError)
            : await completeDelegationWorkspaceConflict(delegation, status.state, integrationError)
          const updated = await updateAiDelegation(delegation.id, {
            integrationStatus: status.state,
            integrationTurnId: status.turnId ?? delegation.integrationTurnId ?? null,
            integrationError,
            integrationCompletedAt: new Date().toISOString(),
            workspaceResult: workspace.result,
            workspaceError: workspace.error,
            childError: delegation.childStatus === 'completed' ? workspace.result?.childError ?? null : workspace.error ?? delegation.childError ?? null,
          })
          if (await advanceWorkspaceIntegration(updated, workspace)) continue
          await updateAiDelegation(delegation.id, { state: 'waiting-parent' })
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          if (error?.status !== 404) continue
          await updateAiDelegation(delegation.id, {
            state: 'integration-recovery-required',
            integrationStatus: 'interrupted-by-restart',
            integrationError: 'AionUi가 통합 충돌 해결 실행 상태를 더 이상 보유하지 않습니다. 작업공간을 보존한 채 명시적인 재개가 필요합니다.',
            recoveryRequiredAt: delegation.recoveryRequiredAt ?? new Date().toISOString(),
            integrationResource: null,
          })
        }
        continue
      }

      await processAiParentWake(delegation)
    }
  } finally {
    finishItem()
    aiDelegationPollRunning = false
    const totalMs = Math.round(performance.now() - pollStartedAt)
    if (totalMs >= aiDelegationSlowPollLogMs) {
      console.warn('[AI delegation poll timing]', JSON.stringify({
        totalMs, drainMs, stopping: runtimeLifecycle.signal.aborted,
        slowItems: slowItems.sort((first, second) => second.elapsedMs - first.elapsedMs).slice(0, 5),
      }))
    }
  }
}

function sameAiConversationRuntime(first, second) {
  return first?.conversationId === second?.conversationId
    && first?.state === second?.state
    && first?.isProcessing === second?.isProcessing
    && first?.pendingConfirmations === second?.pendingConfirmations
    && first?.turnId === second?.turnId
    && first?.conversationCount === second?.conversationCount
    && JSON.stringify(first?.activeConversationIds ?? []) === JSON.stringify(second?.activeConversationIds ?? [])
}

function normalizeAiConversationRuntime(conversationId, conversation, observedAt = new Date().toISOString()) {
  return conversation?.runtime && typeof conversation.runtime === 'object'
    ? normalizeAionUiConversationRuntime(conversationId, conversation.runtime, observedAt)
    : unavailableAiConversationRuntime(conversationId, observedAt)
}

function aiConversationRuntimeSnapshot(mapId) {
  const prefix = `${mapId}:`
  return [...aiConversationRuntimeStates.entries()]
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, runtime]) => ({ nodeId: key.slice(prefix.length), runtime }))
}

function aiConversationRuntimeSummary(mapId) {
  return {
    mapId,
    activeCount: aiConversationRuntimeSnapshot(mapId).filter((item) => item.runtime.state === 'running').length,
  }
}

async function aiConversationWorkStates(mapId, requestedCardIds = []) {
  const map = await readMap(mapId)
  if (!map || map.trashedAt) return null

  const requestedIds = [...new Set(requestedCardIds)]
  const nodesById = new Map(map.nodes.map((node) => [node.id, node]))
  const missingCardIds = requestedIds.filter((cardId) => !nodesById.has(cardId))
  if (missingCardIds.length > 0) {
    return { error: 'CARD_NOT_FOUND', missingCardIds }
  }

  const runtimes = await refreshAiConversationRuntimeForMap(mapId)
  const runtimesByNodeId = new Map(runtimes.map((item) => [item.nodeId, item.runtime]))
  const nodes = requestedIds.length > 0 ? requestedIds.map((cardId) => nodesById.get(cardId)) : map.nodes
  const cards = nodes.map((node) => {
    const conversationIds = aiConversationIdsFromData(node.data)
    const conversationId = typeof node.data?.aiConversationId === 'string' ? node.data.aiConversationId.trim() : conversationIds.at(-1) ?? ''
    const runtime = conversationIds.length > 0 ? runtimesByNodeId.get(node.id) : null
    const state = runtime?.state ?? (conversationIds.length > 0 ? 'unknown' : 'unlinked')
    return {
      cardId: node.id,
      label: node.data?.label ?? node.id,
      conversationId: conversationId || null,
      conversationCount: conversationIds.length,
      activeConversationIds: runtime?.activeConversationIds ?? [],
      state,
      isActive: state === 'running' || state === 'waiting-confirmation',
      isProcessing: runtime?.isProcessing ?? false,
      pendingConfirmations: runtime?.pendingConfirmations ?? 0,
      turnId: runtime?.turnId ?? null,
      observedAt: runtime?.observedAt ?? null,
    }
  })

  return {
    mapId,
    mapVersion: map.version,
    cards,
    activeCardIds: cards.filter((card) => card.isActive).map((card) => card.cardId),
    stateGuide: {
      running: 'AI가 현재 응답을 생성하거나 도구를 실행하는 중',
      'waiting-confirmation': 'AI 작업이 사용자 승인 또는 확인을 기다리는 중',
      idle: '연결된 AI 대화가 현재 작업 중이 아님. 카드 업무 완료를 뜻하지 않음',
      unknown: '대화는 연결되어 있지만 AionUi 런타임 상태를 확인하지 못함',
      unlinked: '연결된 AI 대화가 없음',
    },
  }
}

function broadcastAiConversationRuntime(mapId, nodeId, runtime) {
  broadcastEvent(
    { type: 'ai-conversation-runtime', mapId, nodeId, runtime },
    (client) => client.mapId === mapId,
  )
}

function updateAiConversationRuntimeSummary(mapId) {
  const summary = aiConversationRuntimeSummary(mapId)
  const previousCount = aiConversationRuntimeSummaries.get(mapId)
  aiConversationRuntimeSummaries.set(mapId, summary.activeCount)
  if (previousCount !== summary.activeCount) {
    broadcastEvent({ type: 'ai-conversation-runtime-summary', ...summary })
  }
  return summary
}

function clearAiConversationRuntimeMap(mapId) {
  const prefix = `${mapId}:`
  for (const [key] of aiConversationRuntimeStates) {
    if (!key.startsWith(prefix)) continue
    aiConversationRuntimeStates.delete(key)
    broadcastAiConversationRuntime(mapId, key.slice(prefix.length), null)
  }
  const previousCount = aiConversationRuntimeSummaries.get(mapId)
  aiConversationRuntimeSummaries.delete(mapId)
  if (previousCount !== undefined && previousCount !== 0) {
    broadcastEvent({ type: 'ai-conversation-runtime-summary', mapId, activeCount: 0 })
  }
}

function fetchAiConversationRuntimeSnapshot(machineId = machineRegistry.mainMachineId, force = false) {
  const targetMachineId = normalizeMachineId(machineId) || machineRegistry.mainMachineId
  const state = aiConversationRuntimeSnapshotStates.get(targetMachineId) ?? {
    request: null,
    cache: null,
    cachedAt: 0,
    lastSuccessAt: 0,
  }
  aiConversationRuntimeSnapshotStates.set(targetMachineId, state)
  if (state.request) return state.request
  if (!force
    && state.cache
    && Date.now() - state.cachedAt < aiConversationRuntimePollIntervalMs) {
    return Promise.resolve(state.cache)
  }
  const request = fetchAionUiOn(targetMachineId, '/api/internal/conversation-runtimes/active', { timeoutMs: 2_500 })
    .then((snapshot) => {
      const parsed = parseAionUiActiveConversationRuntimeSnapshot(snapshot)
      state.lastSuccessAt = Date.now()
      return { available: true, retainPrevious: false, ...parsed }
    })
    .catch(() => ({
      available: false,
      retainPrevious: state.lastSuccessAt > 0
        && Date.now() - state.lastSuccessAt <= aiConversationRuntimeFailureGraceMs,
      observedAt: new Date().toISOString(),
      runtimes: new Map(),
    }))
    .then((snapshot) => {
      state.cache = snapshot
      state.cachedAt = Date.now()
      return snapshot
    })
    .finally(() => {
      state.request = null
    })
  state.request = request
  return request
}

function cardConversationHandoffBlockersFor(conversationId, excludedInstructionId = null) {
  return cardConversationHandoffBlockers(conversationId, {
    delegations: aiDelegations.values(),
    instructions: groupDocumentInstructions.values(),
    leases: [...Object.values(localWorkspacePoolManager.state?.leases ?? {}), ...Object.values(remoteWorkspacePool.state?.leases ?? {})],
    excludedInstructionId,
    delegationActive: (id) => aiDelegationActions.has(id) || integrationRecoveryQueue.running.has(id),
    instructionActive: (id) => groupDocumentInstructionActions.has(id),
  })
}

function cardConversationHandoffBusy(conversationId, excludedInstructionId = null) {
  return cardConversationHandoffBlockersFor(conversationId, excludedInstructionId).length > 0
}

function cardConversationWorkerRoots(machineId) {
  return machineId === machineRegistry.mainMachineId
    ? (localWorkspacePoolManager.registry?.workspaces ?? []).filter((item) => item.role === 'worker').map((item) => item.root)
    : [
      ...[...Object.values(remoteWorkspacePool.state?.reports ?? {}), ...Object.values(remoteWorkspacePool.state?.pools ?? {})]
        .filter((item) => item.machineId === machineId).flatMap((item) => item.workspaces.map((worker) => worker.projectRoot)),
      ...Object.values(remoteWorkspacePool.state?.leases ?? {}).filter((item) => item.ownership?.machineId === machineId).map((item) => item.projectRoot),
    ]
}

// 사용자가 이전 대화의 최신 메시지에 대상 대화 ID를 직접 적었는지 AionUi 기록으로 확인한다.
async function verifyExplicitCardConversationTarget({ machineId, predecessorConversationId, targetConversationId }) {
  let page
  try {
    page = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(predecessorConversationId)}/messages?limit=100&content_mode=full`,
      { timeoutMs: 10_000, singleTarget: true, strictJson: true })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    throw cardConversationStartError('CARD_CONVERSATION_START_TARGET_UNVERIFIED', '이전 대화의 사용자 메시지를 확인하지 못해 기존 대화 인계를 접수하지 않았습니다. 잠시 뒤 같은 requestId로 다시 요청하세요.', 503)
  }
  if (!Array.isArray(page?.items)) {
    throw cardConversationStartError('CARD_CONVERSATION_START_TARGET_UNVERIFIED', '이전 대화의 사용자 메시지를 확인하지 못해 기존 대화 인계를 접수하지 않았습니다. 잠시 뒤 같은 requestId로 다시 요청하세요.', 503)
  }
  return explicitTargetConversationEvidence(page.items, { predecessorConversationId, targetConversationId })
}

// 기존 대화 인계는 대상 대화의 실제 설정을 그대로 쓴다. 실행 중이거나 worker 작업공간이면 전송하지 않는다.
async function prepareExistingCardConversationStart(record, map, card) {
  const targetConversationId = record.input.targetConversationId
  const invalid = (message) => cardConversationStartError('CARD_CONVERSATION_START_TARGET_INVALID', message)
  const link = aiConversationLinksFromData(card?.data).find((item) => item.conversationId === targetConversationId)
  if (!link) throw invalid('대상 대화가 이 카드에 연결되어 있지 않습니다.')
  let conversation
  try {
    conversation = await fetchAionUiOn(record.machineId, `/api/conversations/${encodeURIComponent(targetConversationId)}`, { timeoutMs: 5_000 })
  } catch (error) {
    if (error?.status === 404) throw invalid('대상 대화를 AionUi에서 찾을 수 없습니다.')
    throw error
  }
  if (!conversation || Array.isArray(conversation) || String(conversation.id ?? '') !== targetConversationId) {
    throw invalid('대상 대화를 AionUi에서 확인하지 못했습니다.')
  }
  const runtimeState = normalizeAiConversationRuntime(targetConversationId, conversation).state
  if (runtimeState !== 'idle') {
    throw cardConversationStartError('CARD_CONVERSATION_START_TARGET_BUSY', runtimeState === 'unknown'
      ? '대상 대화의 실행 상태를 확인하지 못했습니다. AionUi 연결을 확인한 뒤 새 requestId로 요청하세요.'
      : '대상 대화가 실행 중이거나 확인을 기다리고 있습니다. 대화가 끝난 뒤 새 requestId로 요청하세요.')
  }
  const actualModelId = String(conversation.extra?.current_model_id ?? '').trim()
  const actualWorkspace = String(conversation.extra?.workspace ?? '').trim()
  const actualAccountId = String(conversation.extra?.claude_account_id ?? '').trim()
  const selection = aiDelegationSelectionFromSource({ ...link,
    ...(actualModelId && actualModelId !== link.model?.id ? { model: { id: actualModelId, label: actualModelId } } : {}),
    ...(actualWorkspace ? { workspace: actualWorkspace } : {}),
    ...(actualAccountId ? { claudeAccountId: actualAccountId } : {}) })
  if (!selection) throw invalid('대상 대화의 AI 종류와 모델을 확인하지 못했습니다.')
  if (isAiDelegationModelBlocked(selection.model.id)) throw cardConversationStartError('CARD_CONVERSATION_START_MODEL_BLOCKED', '대상 대화의 모델이 공통 모델 정책에서 제한되어 있습니다.')
  if (isCardConversationWorkerWorkspace(selection.workspace, cardConversationWorkerRoots(record.machineId))) {
    throw cardConversationStartError('CARD_CONVERSATION_START_WORKER_FORBIDDEN', 'worker 작업공간의 대화는 위임으로만 사용합니다. 이 도구로 인계하지 마세요.')
  }
  return { async materialize() {
    const { token, attribution } = issueDelegatedAttribution({ mapId: record.mapId, cardId: record.cardId, conversationId: targetConversationId,
      selection, startedBy: record.startedBy, homeMachineId: record.machineId })
    await persistAiAttributions()
    return { attributionKey: sessionTokenKey(token), selection: attribution.selection,
      requestedConfig: { agentId: selection.agent.id, modelId: selection.model.id, modeId: selection.mode?.id ?? null,
        thoughtLevelId: selection.thoughtLevel?.id ?? null, enabledSkillIds: selection.enabledSkillIds,
        disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds, mcpIds: selection.mcpIds, workspace: selection.workspace,
        claudeAccountId: selection.claudeAccountId ?? null, claudeAccount: null, source: 'existing-conversation' },
      payload: { operationId: record.id, actorConversationId: record.predecessorConversationId, strategy: 'resume',
        targetConversationId, instruction: buildCardConversationStartPrompt(record, token) } }
  } }
}

const persistCardConversationStarts = () => persistSharedState(cardConversationStartsFile, () => [...cardConversationStartRecords.values()])
const cardConversationStarts = createCardConversationStarts({
  records: cardConversationStartRecords,
  enrich(record) {
    const owner = [...groupDocumentInstructions.values()].find((item) => item.rootHandoff?.requestId === record.requestId)
    if (!owner) return record
    if (record.input.targetConversationId) {
      throw cardConversationStartError('CARD_CONVERSATION_START_POLICY_CHANGED', '서버가 요청한 루트 인계는 안내받은 설정의 새 대화로만 진행합니다. 기존 대화를 지정하지 마세요.')
    }
    if (owner.state !== 'queued' || owner.targetMapId !== record.mapId || owner.targetCardId !== record.cardId
      || owner.startedBy !== record.startedBy || owner.rootHandoff.predecessorConversationId !== record.predecessorConversationId
      || owner.targetHomeMachineId !== record.machineId) {
      throw cardConversationStartError('CARD_CONVERSATION_START_POLICY_CHANGED', '현재 루트 인계 요청과 대화·카드·실행 머신이 일치하지 않습니다.')
    }
    for (const key of ['agentId', 'modelId', 'thoughtLevelId', 'modeId', 'workspace', 'claudeAccountId']) {
      const supplied = record.input.newConversation[key]
      if (supplied !== undefined && supplied !== owner.rootHandoff.newConversation[key]) {
        throw cardConversationStartError('CARD_CONVERSATION_START_POLICY_CHANGED', '인계 설정이 서버 위임 규칙과 다릅니다. 서버가 안내한 설정으로 요청하세요.')
      }
    }
    return { ...record, policyInstructionId: owner.id, acceptanceRequired: true }
  },
  persist: persistCardConversationStarts,
  mutate: (mapId, action) => withAiResources([mapId], () => storageChanges.run(async () => {
    const stores = [cardConversationStartRecords, aiAttributions, aiConversationOrigins, aiConversationAttributions]
    const snapshots = stores.map((store) => structuredClone([...store]))
    storageChanges.onRollback(() => stores.forEach((store, index) => { store.clear(); for (const [key, value] of snapshots[index]) store.set(key, value) }))
    return action()
  })),
  async validate(record, { initial, resultOnly } = {}) {
    if (!record) throw cardConversationStartError('CARD_CONVERSATION_START_NOT_FOUND', '인계 요청을 찾을 수 없습니다.', 404)
    const user = users.find((item) => item.id === record.startedBy && item.active !== false)
    if (!user || !canEdit(user) || !machineAccessibleByUser(user, record.machineId)) {
      throw cardConversationStartError('CARD_CONVERSATION_START_FORBIDDEN', '인계 요청의 편집자 또는 실행 머신 권한을 확인할 수 없습니다.', 403)
    }
    const map = await readMap(record.mapId)
    const card = map?.nodes.find((node) => node.id === record.cardId)
    if (!map || map.trashedAt || !card) throw cardConversationStartError('CARD_CONVERSATION_START_CARD_NOT_FOUND', '인계할 카드를 찾을 수 없습니다.', 404)
    assertConversationOwner(user, record.predecessorConversationId)
    if (record.input.targetConversationId) assertConversationOwner(user, record.input.targetConversationId)
    if (resultOnly) return
    if (record.policyInstructionId) {
      const owner = groupDocumentInstructions.get(record.policyInstructionId)
      if (!owner || owner.state !== 'queued' || owner.rootHandoff?.requestId !== record.requestId
        || !rootHandoffDocumentMatches(map, record.cardId, owner.rootHandoff)) {
        throw cardConversationStartError('CARD_CONVERSATION_START_POLICY_CHANGED', '대기 지시 또는 인계 대상 문서가 변경되어 담당을 전환하지 않았습니다.')
      }
    }
    documentReconstruction.assertWritable(record.mapId)
    if (map.archivedAt || card.data.reference || card.data.kind === 'image') {
      throw cardConversationStartError('CARD_CONVERSATION_START_ORIGINAL_CARD_REQUIRED', '편집 가능한 원본 카드에서만 대화를 인계할 수 있습니다.')
    }
    const origin = aiConversationOrigins.get(record.predecessorConversationId)
    if (!origin || origin.mapId !== record.mapId || origin.cardId !== record.cardId) {
      throw cardConversationStartError('CARD_CONVERSATION_START_ORIGIN_CHANGED', '이전 대화의 원본 카드 연결이 변경되었습니다.')
    }
    if (record.machineId !== conversationHomeMachineId(record.predecessorConversationId, origin)) {
      throw cardConversationStartError('CARD_CONVERSATION_START_MACHINE_MISMATCH', '현재 대화와 같은 실행 머신에서 인계하세요. 머신 간 대화 이전은 지원하지 않습니다.')
    }
    // 기존 대화 인계 대상은 같은 카드에 연결된 같은 실행 머신의 대화로 한정한다.
    const targetConversationId = record.input.targetConversationId
    if (targetConversationId) {
      const targetOrigin = aiConversationOrigins.get(targetConversationId)
      if (!targetOrigin || targetOrigin.mapId !== record.mapId || targetOrigin.cardId !== record.cardId
        || !aiConversationLinksFromData(card.data).some((item) => item.conversationId === targetConversationId)
        || conversationHomeMachineId(targetConversationId, targetOrigin) !== record.machineId) {
        throw cardConversationStartError('CARD_CONVERSATION_START_TARGET_INVALID', '대상 대화가 이 카드에 연결된 같은 실행 머신의 대화가 아닙니다. 다른 카드나 머신의 대화로는 인계하지 않습니다.')
      }
    }
    if (initial && primaryAiConversationIdFromData(card.data) !== record.predecessorConversationId) {
      throw cardConversationStartError('CARD_CONVERSATION_START_REPRESENTATIVE_CHANGED', '현재 카드의 대표 대화가 이전 대화와 다릅니다.')
    }
    if (record.linkedAt) return
    const blockers = cardConversationHandoffBlockersFor(record.predecessorConversationId, record.policyInstructionId)
    if (blockers.length) {
      throw Object.assign(cardConversationStartError('CARD_CONVERSATION_START_WORK_BUSY',
        `진행 중인 위임·그룹 지시 또는 작업공간 복구·보고를 마친 뒤 인계하세요. 막고 있는 항목: ${cardConversationHandoffBlockersSummary(blockers)}`),
      { blockers: blockers.slice(0, 20) })
    }
    if (aiConversationRemoval.isRemoving(record.predecessorConversationId)) {
      throw cardConversationStartError('CARD_CONVERSATION_START_REMOVAL_PENDING', '이전 대화의 삭제 처리가 진행 중입니다.')
    }
    if (targetConversationId) {
      // 전달 전에만 확인한다. 전달 뒤 인계를 받은 대화가 바로 시작한 작업이 대표 전환을 막지 않게 한다.
      const targetBlockers = initial ? cardConversationHandoffBlockersFor(targetConversationId) : []
      if (targetBlockers.length) {
        throw Object.assign(cardConversationStartError('CARD_CONVERSATION_START_TARGET_BUSY',
          `대상 대화의 진행 중인 위임·그룹 지시 또는 작업공간 복구·보고를 마친 뒤 인계하세요. 막고 있는 항목: ${cardConversationHandoffBlockersSummary(targetBlockers)}`),
        { blockers: targetBlockers.slice(0, 20) })
      }
      if (aiConversationRemoval.isRemoving(targetConversationId)) {
        throw cardConversationStartError('CARD_CONVERSATION_START_REMOVAL_PENDING', '대상 대화의 삭제 처리가 진행 중입니다.')
      }
    }
  },
  async prepare(record) {
    const map = await readMap(record.mapId)
    const card = map?.nodes.find((node) => node.id === record.cardId)
    if (record.input.targetConversationId) return prepareExistingCardConversationStart(record, map, card)
    const previous = aiConversationLinksFromData(card?.data).find((item) => item.conversationId === record.predecessorConversationId)
    // Claude 계정은 요청값을 쓰고, 없으면 이 도구를 호출한 현재 대화와 같은 계정을 쓴다.
    // AionUi가 반환한 현재 대화의 실제 계정(값이 없으면 기본 계정)을 우선하고, 대화를 확인하지 못하면 연결 기록을 쓴다.
    const requestedClaudeAccountId = record.input.newConversation.claudeAccountId
    let claudeAccountId = requestedClaudeAccountId
    if (!claudeAccountId) {
      const current = await fetchAionUiOn(record.machineId,
        `/api/conversations/${encodeURIComponent(record.predecessorConversationId)}`, { timeoutMs: 5_000 })
      claudeAccountId = current && !Array.isArray(current) && String(current.id ?? '') === record.predecessorConversationId
        ? String(current.extra?.claude_account_id ?? '').trim() || DEFAULT_CLAUDE_ACCOUNT_ID
        : previous?.claudeAccountId ?? DEFAULT_CLAUDE_ACCOUNT_ID
    }
    const policyInstruction = record.policyInstructionId ? groupDocumentInstructions.get(record.policyInstructionId) : null
    const selection = policyInstruction ? aiDelegationSelectionFromSource(policyInstruction.pendingSelection)
      : await delegationCreateSelection({ ...card, data: { ...card.data, aiConversations: previous ? [previous] : [] } },
      { ...record.input.newConversation, claudeAccountId }, { ...previous, conversationId: record.predecessorConversationId, selection: previous,
        homeMachineId: record.machineId }, record.machineId, { inheritClaudeAccount: true })
    if (requestedClaudeAccountId && selection.claudeAccountId !== requestedClaudeAccountId) {
      throw cardConversationStartError('CARD_CONVERSATION_START_CLAUDE_ACCOUNT_INVALID',
        '새 대화의 AI 종류에서 선택할 수 없는 Claude 계정입니다. 계정 목록을 확인한 뒤 새 requestId로 요청하세요.', 400)
    }
    if (isAiDelegationModelBlocked(selection.model.id)) throw cardConversationStartError('CARD_CONVERSATION_START_MODEL_BLOCKED', '공통 모델 정책에서 허용된 모델로 인계하세요.')
    if (isCardConversationWorkerWorkspace(selection.workspace, cardConversationWorkerRoots(record.machineId))) {
      throw cardConversationStartError('CARD_CONVERSATION_START_WORKER_FORBIDDEN', 'worker 작업공간은 위임으로만 배정할 수 있습니다. 이 도구로 점유하거나 인계하지 마세요.')
    }
    const title = await formatAiCardConversationTitle(map, card)
    return { async materialize() {
      const { token, attribution } = issueDelegatedAttribution({ mapId: record.mapId, cardId: record.cardId,
        selection, startedBy: record.startedBy, homeMachineId: record.machineId })
      await persistAiAttributions()
      return { attributionKey: sessionTokenKey(token), selection: attribution.selection,
        requestedConfig: { agentId: selection.agent.id, modelId: selection.model.id, modeId: selection.mode?.id ?? null,
          thoughtLevelId: selection.thoughtLevel?.id ?? null, enabledSkillIds: selection.enabledSkillIds,
          disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds, mcpIds: selection.mcpIds, workspace: selection.workspace,
          claudeAccountId: selection.claudeAccountId ?? null, claudeAccount: selection.claudeAccount ?? null },
        payload: { operationId: record.id, actorConversationId: record.predecessorConversationId, strategy: 'new',
          create: { agentId: selection.agent.id, title, modelId: selection.model.id, mode: selection.mode?.id ?? null,
            thoughtLevel: selection.thoughtLevel?.id ?? null, enabledSkillIds: selection.enabledSkillIds,
            disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds, mcpIds: selection.mcpIds, workspace: selection.workspace,
            ...(claudeAccountRequestId(selection.claudeAccountId) ? { claudeAccountId: claudeAccountRequestId(selection.claudeAccountId) } : {}) },
          instruction: buildCardConversationStartPrompt(record, token) } }
    } }
  },
  async bind(record, conversationId) {
    // 기존 대화는 카드 연결·원본 기록이 이미 있다. 연결 설정을 덮어쓰지 않고 이번 인계 귀속만 묶는다.
    if (record.input.targetConversationId) {
      if (conversationId !== record.input.targetConversationId) {
        throw cardConversationStartError('CARD_CONVERSATION_START_BINDING_CONFLICT', '인계를 받은 대화가 지정한 대상 대화와 다릅니다.')
      }
      const attribution = aiAttributions.get(record.attributionKey)
      if (!attribution) throw cardConversationStartError('CARD_CONVERSATION_START_ATTRIBUTION_MISSING', '대상 대화의 작성자 귀속 정보를 찾을 수 없습니다.')
      aiAttributions.set(record.attributionKey, { ...attribution, conversationId })
      await persistAiAttributions()
      return
    }
    const origin = aiConversationOrigins.get(conversationId)
    if (origin && (origin.mapId !== record.mapId || origin.cardId !== record.cardId || origin.homeMachineId !== record.machineId)) {
      throw cardConversationStartError('CARD_CONVERSATION_START_BINDING_CONFLICT', '생성된 대화가 다른 카드 또는 머신에 연결되어 있습니다.')
    }
    const attribution = aiAttributions.get(record.attributionKey)
    if (!attribution) throw cardConversationStartError('CARD_CONVERSATION_START_ATTRIBUTION_MISSING', '새 대화의 작성자 귀속 정보를 찾을 수 없습니다.')
    aiAttributions.set(record.attributionKey, { ...attribution, conversationId })
    const link = normalizeAiConversationLink({ ...record.selection, conversationId, homeMachineId: record.machineId,
      startedBy: { id: record.startedBy, label: users.find((item) => item.id === record.startedBy)?.name ?? record.startedBy },
      startedAt: record.attemptedAt, linkedAt: new Date().toISOString() })
    rememberAiConversationOrigin({ ...link, mapId: record.mapId, cardId: record.cardId, startedBy: record.startedBy })
    const map = await readMap(record.mapId)
    const user = users.find((item) => item.id === record.startedBy)
    await saveMap(map.id, { nodes: map.nodes.map((node) => node.id === record.cardId
      ? { ...node, data: withAiConversationLink(node.data, link, { makeCurrent: false }) } : node), edges: map.edges },
    user, map.title, map.color, 'content', { expectedVersion: map.version })
    await persistAiAttributions()
    await persistAiConversationOrigins()
  },
  async promote(record) {
    const map = await readMap(record.mapId)
    const card = map.nodes.find((node) => node.id === record.cardId)
    if (![record.predecessorConversationId, record.conversationId].includes(primaryAiConversationIdFromData(card.data))) {
      throw cardConversationStartError('CARD_CONVERSATION_START_REPRESENTATIVE_CHANGED', '인계 중 다른 대화가 대표로 연결되었습니다. 기존 연결을 덮어쓰지 않았습니다.')
    }
    const user = users.find((item) => item.id === record.startedBy)
    const link = aiConversationLinksFromData(card.data).find((item) => item.conversationId === record.conversationId)
    if (!link) throw cardConversationStartError('CARD_CONVERSATION_START_LINK_MISSING', '새 대화의 카드 연결 이력을 찾을 수 없습니다.')
    const updated = await linkStoredConversation(map.id, card.id, record.conversationId, link, user, { makePrimary: true })
    const attribution = aiAttributions.get(record.attributionKey)
    aiConversationAttributions.set(conversationAttributionKey(map.id, card.id), { ...attribution,
      conversationId: record.conversationId, linkedAt: link.linkedAt, refreshedAt: new Date().toISOString() })
    await persistAiConversationAttributions()
    broadcastEvent({ type: 'ai-conversation-linked', mapId: map.id, nodeId: card.id, conversationId: record.conversationId,
      conversation: link, sourceClientId: null, updatedAt: updated.updatedAt, updatedBy: publicUser(user) })
  },
  verifyExplicitTarget: verifyExplicitCardConversationTarget,
  call: fetchAionUiOn,
  isRemote: (machineId) => machineId !== machineRegistry.mainMachineId,
  background: (action) => trackStorageBackground(action, 'Card conversation start'),
  log: (record) => console.info('[Card conversation start]', JSON.stringify(record)),
})

const aiConversationConnection = createAiConversationConnection({
  assertOwner: assertConversationOwner,
  async readContext(_user, mapId, cardId) {
    documentReconstruction.assertWritable(mapId)
    const map = await readMap(mapId)
    const card = map?.nodes.find((node) => node.id === cardId)
    if (!map || map.trashedAt || !card) throw conversationConnectionError('카드를 찾을 수 없습니다.', 404)
    if (map.archivedAt || card.data.kind === 'image' || card.data.reference) {
      throw conversationConnectionError('편집 가능한 원본 카드에만 대화를 연결할 수 있습니다.')
    }
    return { map, card }
  },
  machinesForUser: (user) => machineRegistry.machines.filter((machine) => machineAccessibleByUser(user, machine.machineId))
    .map((machine) => ({ machineId: machine.machineId, label: machine.label,
      online: machine.machineId === machineRegistry.mainMachineId
        || Boolean(machine.lastSeenAt && Date.now() - Date.parse(machine.lastSeenAt) <= runnerOnlineWithinMs) })),
  async findBinding(conversationId, machineId, mapId, cardId) {
    const origin = aiConversationOrigins.get(conversationId)
    // 대화가 카드를 조회한 것만으로도 출처가 기록된다. 연결 여부는 원본 카드에서 확인한다.
    const documents = await listMaps({ includeArchived: true, includeTrashed: true, includePending: true })
    const mapIds = new Set(documents.map((document) => document.id))
    if (origin) mapIds.add(origin.mapId)
    for (const id of mapIds) {
      const other = await readMapProjection(id, {}, ({ map }) => ({ id: map.id, title: map.title,
        nodes: map.nodes.filter((node) => !node.data.reference && isAiConversationLinked(node.data, conversationId))
          .map((node) => ({ id: node.id, label: node.data.label, links: aiConversationLinksFromData(node.data) })) }))
      for (const node of other?.nodes ?? []) {
        const sourceMachineId = conversationHomeMachineId(conversationId, node.links.find((item) => item.conversationId === conversationId))
        if (other.id !== mapId || node.id !== cardId || sourceMachineId !== machineId) {
          return { mapId: other.id, cardId: node.id, documentTitle: other.title, cardTitle: node.label,
            homeMachineLabel: machineLabel(sourceMachineId) }
        }
      }
    }
    if (origin && origin.homeMachineId !== machineId) {
      return { kind: 'machine', homeMachineLabel: machineLabel(origin.homeMachineId) }
    }
    return null
  },
  call: fetchAionUiOn,
  isRemoving: (id) => aiConversationRemoval.isRemoving(id),
  withMutation: (mapId, action) => withAiResources([mapId], () => storageChanges.run(async () => {
    const stores = [aiConversationAttributions, aiConversationOrigins]
    const snapshots = stores.map((store) => structuredClone([...store]))
    storageChanges.onRollback(() => stores.forEach((store, index) => { store.clear(); for (const [key, value] of snapshots[index]) store.set(key, value) }))
    return action()
  })),
  async link({ map, card }, conversation, homeMachineId, user) {
    const conversationId = conversation.id
    const existing = aiConversationLinksFromData(card.data).find((item) => item.conversationId === conversationId)
    const selection = aiConversationLinkFromAionUiConversation(conversation)
    const conversationLink = normalizeAiConversationLink({ ...existing, ...selection, homeMachineId,
      workspacePoolId: workspacePoolManager.poolForWorkspace(selection?.workspace)?.poolId ?? null,
      startedBy: existing?.startedBy ?? { id: user.id, label: user.name },
      startedAt: normalizedIsoDate(conversation.created_at, existing?.startedAt ?? null),
      linkedAt: existing?.linkedAt ?? new Date().toISOString() })
    const updatedMap = await saveMap(map.id, {
      nodes: map.nodes.map((node) => node.id === card.id ? { ...node, data: withAiConversationLink(node.data, conversationLink) } : node),
      edges: map.edges,
    }, user, map.title, map.color, 'content', { expectedVersion: map.version })
    rememberAiConversationOrigin({ ...conversationLink, mapId: map.id, cardId: card.id,
      startedBy: conversationLink.startedBy?.id ?? user.id }, { assignCard: true })
    const key = conversationAttributionKey(map.id, card.id)
    for (const [otherKey, attribution] of aiConversationAttributions) {
      if (otherKey !== key && attribution.conversationId === conversationId) aiConversationAttributions.delete(otherKey)
    }
    if (conversationLink.agent?.id && conversationLink.model?.id) {
      aiConversationAttributions.set(key, { mapId: map.id, cardId: card.id, conversationId, homeMachineId,
        agentId: conversationLink.agent.id, agentName: conversationLink.agent.label,
        modelId: conversationLink.model.id, modelName: conversationLink.model.label,
        authorName: formatAiAuthorName(conversationLink.agent.label, conversationLink.model.label),
        providerId: conversationLink.providerId ?? null, startedBy: conversationLink.startedBy?.id ?? user.id,
        linkedAt: conversationLink.linkedAt, refreshedAt: new Date().toISOString() })
    } else aiConversationAttributions.delete(key)
    // 하나가 실패한 뒤 다른 쓰기가 롤백 범위를 벗어나 완료되지 않도록 순서대로 준비한다.
    await persistAiConversationOrigins()
    await persistAiConversationAttributions()
    return { map: updatedMap, card: updatedMap.nodes.find((node) => node.id === card.id), conversation: conversationLink }
  },
})

const aiConversationRemoval = createAiConversationRemoval({
  async readContext(user, mapId, cardId, conversationId) {
    if (aiConversationConnection.isLinking(conversationId)) throw conversationRemovalError('이 대화의 연결을 처리 중입니다. 잠시 후 다시 시도해 주세요.')
    documentReconstruction.assertWritable(mapId)
    const map = await readMap(mapId)
    const card = map?.nodes.find((node) => node.id === cardId)
    if (!map || map.trashedAt || !card) throw conversationRemovalError('카드를 찾을 수 없습니다.', 404)
    const link = aiConversationLinksFromData(card.data).find((item) => item.conversationId === conversationId)
    const machineId = link ? conversationHomeMachineId(conversationId, link) : null
    if (link && !machineAccessibleByUser(user, machineId)) {
      throw conversationRemovalError('대화가 속한 머신을 사용할 권한이 없습니다.', 403)
    }
    if (link && machineId !== machineRegistry.mainMachineId) {
      const machine = findMachine(machineRegistry, machineId)
      const lastSeenAt = Date.parse(machine?.lastSeenAt ?? '')
      if (!Number.isFinite(lastSeenAt) || Date.now() - lastSeenAt > runnerOnlineWithinMs) {
        throw conversationRemovalError('대화가 속한 머신이 연결되어 있지 않습니다. 연결 후 다시 시도해 주세요.', 503)
      }
    }
    return { map, card, link, machineId }
  },
  async assertSafe({ map, card, machineId }, conversationId) {
    const references = (item) => ['conversationId', 'parentConversationId', 'targetConversationId', 'requestedConversationId', 'sourceConversationId', 'replyConversationId']
      .some((key) => item?.[key] === conversationId)
    const busyDelegation = [...aiDelegations.values()].some((item) => references(item)
      && (!['completed', 'cancelled', 'closed'].includes(item.state)
        || item.reportPending || item.pendingRecovery || aiDelegationActions.has(item.id) || integrationRecoveryQueue.running.has(item.id)))
    // 만료·실패한 지시는 자동 전달 대상이 아니다. 남은 과거 전달 정보만으로 삭제를 막지 않는다.
    const busyInstruction = [...groupDocumentInstructions.values()].some((item) => references(item)
      && (!['replied', 'failed', 'cancelled', 'closed', 'expired'].includes(item.state) || groupDocumentInstructionActions.has(item.id)))
    const busyLease = [...Object.values(localWorkspacePoolManager.state?.leases ?? {}), ...Object.values(remoteWorkspacePool.state?.leases ?? {})]
      .some((item) => references(item) && !['completed', 'cancelled'].includes(item.status))
    if (busyDelegation || busyInstruction || busyLease) {
      throw conversationRemovalError('진행 중이거나 복구·보고가 남은 위임 또는 작업공간이 연결되어 있습니다. 해당 처리를 마친 뒤 삭제해 주세요.')
    }
    const linkedElsewhere = (await Promise.all((await listActiveMapIds()).map((id) => readMapProjection(id, {}, (value) => value.runtime))))
      .some((other) => other?.nodes.some((node) => (other.id !== map.id || node.id !== card.id)
        && aiConversationLinksFromData(node.data).some((link) => link.conversationId === conversationId
          && conversationHomeMachineId(conversationId, link) === machineId)))
    if (linkedElsewhere) throw conversationRemovalError('다른 카드에서도 사용 중인 대화입니다. 공용 대화는 이 카드에서 보관·삭제할 수 없습니다.')
  },
  call: fetchAionUiOn,
  async assertIdle(machineId, conversationId) {
    const conversation = await fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}`, { strictJson: true, singleTarget: true })
    if (conversation?.id !== conversationId || conversation.runtime?.state !== 'idle'
      || conversation.runtime?.is_processing !== false
      || normalizeAiConversationRuntime(conversationId, conversation).state !== 'idle') {
      throw conversationRemovalError('실행 중이거나 승인 대기 중인 대화, 또는 실행 상태를 확인하지 못한 대화는 삭제할 수 없습니다.')
    }
  },
  withMutation: (mapId, action) => withAiResources([mapId], () => storageChanges.run(async () => {
    const stores = [aiAttributions, aiConversationAttributions, aiConversationOrigins]
    const snapshots = stores.map((store) => structuredClone([...store]))
    storageChanges.onRollback(() => stores.forEach((store, index) => { store.clear(); for (const [key, value] of snapshots[index]) store.set(key, value) }))
    return action()
  })),
  async unlink({ map, card, link }, conversationId, user) {
    const remainingLinks = removeAiConversationLink(card.data, conversationId)
    const latestConversationId = remainingLinks.at(-1)?.conversationId ?? null
    const nextData = { ...card.data }
    nextData.aiPrimaryConversationId = primaryAiConversationIdFromData(card.data) === conversationId ? null : primaryAiConversationIdFromData(card.data)
    if (remainingLinks.length > 0) nextData.aiConversations = remainingLinks
    else delete nextData.aiConversations
    if (latestConversationId) nextData.aiConversationId = latestConversationId
    else delete nextData.aiConversationId
    const updatedMap = link ? await saveMap(map.id, {
      nodes: map.nodes.map((node) => node.id === card.id ? { ...node, data: nextData } : node), edges: map.edges,
    }, user, map.title, map.color, 'content') : map
    const attributionKey = conversationAttributionKey(map.id, card.id)
    if (aiConversationAttributions.get(attributionKey)?.conversationId === conversationId) aiConversationAttributions.delete(attributionKey)
    for (const [tokenHash, attribution] of aiAttributions.entries()) {
      if (attribution.mapId === map.id && attribution.cardId === card.id && attribution.conversationId === conversationId) aiAttributions.delete(tokenHash)
    }
    const origin = aiConversationOrigins.get(conversationId)
    if (origin?.mapId === map.id && origin.cardId === card.id) aiConversationOrigins.delete(conversationId)
    await Promise.all([persistAiAttributions(), persistAiConversationAttributions(), persistAiConversationOrigins()])
    return { map: updatedMap, card: updatedMap.nodes.find((node) => node.id === card.id), removedConversationId: conversationId, latestConversationId,
      primaryConversationId: primaryAiConversationIdFromData(updatedMap.nodes.find((node) => node.id === card.id)?.data) }
  },
})

async function listCardAiConversations(user, mapId, card, { linkedOnly = false, compact = false } = {}) {
  const cardId = card.id
  const currentAttribution = aiConversationAttributions.get(conversationAttributionKey(mapId, cardId))
  const cardLinks = aiConversationLinksFromData(card.data)
  const links = cardLinks.map((link) => {
    const homeMachineId = conversationHomeMachineId(link.conversationId, link)
    if (link.conversationId !== currentAttribution?.conversationId) {
      return normalizeAiConversationLink({ ...link, homeMachineId })
    }
    return normalizeAiConversationLink({
      ...link,
      homeMachineId,
      agent: link.agent ?? (currentAttribution.agentId ? {
        id: currentAttribution.agentId,
        label: currentAttribution.agentName ?? currentAttribution.agentId,
      } : null),
      model: link.model ?? (currentAttribution.modelId ? {
        id: currentAttribution.modelId,
        label: currentAttribution.modelName ?? currentAttribution.modelId,
      } : null),
      providerId: link.providerId ?? currentAttribution.providerId,
      startedBy: link.startedBy ?? (currentAttribution.startedBy ? {
        id: currentAttribution.startedBy,
        label: users.find((candidate) => candidate.id === currentAttribution.startedBy)?.name ?? currentAttribution.startedBy,
      } : null),
      startedAt: link.startedAt ?? currentAttribution.linkedAt,
      linkedAt: link.linkedAt ?? currentAttribution.linkedAt,
    })
  }).filter(Boolean)
  const observedAt = new Date().toISOString()
  const conversations = await Promise.all(links.map(async (link) => {
    const origin = aiConversationOrigins.get(link.conversationId)
    const recordedWorkspace = origin?.workspace ?? link.workspace
    const recordedWorkspacePool = workspacePoolManager.poolForWorkspace(recordedWorkspace)
    const recordedWorkspacePoolId = recordedWorkspacePool?.poolId
      ?? origin?.workspacePoolId
      ?? link.workspacePoolId
      ?? null
    const recordedLink = normalizeAiConversationLink({
      ...link,
      workspace: recordedWorkspace,
      workspacePoolId: recordedWorkspacePoolId,
    }) ?? link
    const workspaceBinding = recordedWorkspacePool ? 'pool-rebindable' : 'fixed'
    const accessible = conversationAccessibleByUser(user, recordedLink.conversationId, recordedLink)
    const homeMachine = findMachine(machineRegistry, recordedLink.homeMachineId)
    const machineOnline = recordedLink.homeMachineId === machineRegistry.mainMachineId
      || Boolean(homeMachine?.lastSeenAt
        && Date.now() - Date.parse(homeMachine.lastSeenAt) <= runnerOnlineWithinMs)
    // Runner가 끊긴 머신은 상세 조회 요청을 큐에 넣어 목록 전체를 지연시키지 않는다.
    if (linkedOnly || !accessible || !machineOnline) {
      return {
        ...recordedLink,
        workspaceBinding,
        homeMachineLabel: machineLabel(recordedLink.homeMachineId),
        homeMachineRole: recordedLink.homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub',
        accessible,
        machineOnline,
        liveStatusChecked: false,
        linkMissing: false,
        available: false,
        name: '',
        modifiedAt: null,
        runtime: normalizeAiConversationRuntime(recordedLink.conversationId, null, observedAt),
        contextHealth: compact ? undefined : assessAiConversationContextHealth({
          conversationId: recordedLink.conversationId,
          runtimeState: 'unknown',
          conversationTurnCount: null,
          conversationTurnCountExact: false,
          ...aiConversationDelegationContextStats(recordedLink.conversationId),
        }, observedAt),
      }
    }
    // Aion 보관함으로 옮긴 대화는 목록에 표시하고 삭제할 수 있게 한다. 대화 조회와 함께 읽으며, 이 조회는 실패하지 않는다.
    // 보관 상태를 확인하지 못하면(구버전 Aion·일시 오류) archived를 null로 두어 표시하지 않는다.
    const archive = readConversationArchiveState({ conversationId: recordedLink.conversationId,
      call: (pathname, options) => fetchAionUiOn(conversationHomeMachineId(recordedLink.conversationId, recordedLink), pathname, options) })
      .then((state) => ({ archived: state.exists ? state.archived_at !== null : null,
        archivedAt: state.exists && state.archived_at !== null ? normalizedIsoDate(state.archived_at, null) : null }))
      .catch(() => ({ archived: null, archivedAt: null }))
    try {
      const conversation = await fetchAiConversationRuntime(recordedLink.conversationId)
      if (!conversation || String(conversation.id) !== recordedLink.conversationId) throw new Error('AIONUI_CONVERSATION_NOT_FOUND')
      const recoveredLink = aiConversationLinkFromAionUiConversation(conversation)
      const currentWorkspace = recoveredLink?.workspace ?? recordedWorkspace
      const currentWorkspacePool = workspacePoolManager.poolForWorkspace(currentWorkspace)
      const currentWorkspacePoolId = currentWorkspacePool?.poolId
        ?? recordedWorkspacePoolId
      const enrichedLink = normalizeAiConversationLink({
        ...recordedLink,
        agent: recordedLink.agent ?? recoveredLink?.agent,
        model: recordedLink.model ?? recoveredLink?.model,
        providerId: recordedLink.providerId ?? recoveredLink?.providerId,
        mode: recordedLink.mode ?? recoveredLink?.mode,
        thoughtLevel: recordedLink.thoughtLevel ?? recoveredLink?.thoughtLevel,
        skills: recordedLink.skills.length > 0 ? recordedLink.skills : recoveredLink?.skills,
        mcpServers: recordedLink.mcpServers.length > 0 ? recordedLink.mcpServers : recoveredLink?.mcpServers,
        workspace: currentWorkspace,
        workspacePoolId: currentWorkspacePoolId,
        claudeAccountId: recordedLink.claudeAccountId ?? recoveredLink?.claudeAccountId,
        startedAt: recordedLink.startedAt ?? recoveredLink?.startedAt,
      }) ?? recordedLink
      const linkedModelId = cardLinks.find((link) => link.conversationId === recordedLink.conversationId)?.model?.id
      const contextHealth = compact ? undefined : await inspectAiConversationContextHealth(recordedLink.conversationId, conversation, enrichedLink.homeMachineId, {}, linkedModelId)
      return {
        ...enrichedLink,
        workspaceBinding: currentWorkspacePool ? 'pool-rebindable' : 'fixed',
        homeMachineLabel: machineLabel(enrichedLink.homeMachineId),
        homeMachineRole: enrichedLink.homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub',
        accessible: true,
        machineOnline: true,
        liveStatusChecked: true,
        linkMissing: false,
        ...await archive,
        available: true,
        name: String(conversation.name ?? ''),
        startedAt: enrichedLink.startedAt ?? normalizedIsoDate(conversation.created_at),
        modifiedAt: normalizedIsoDate(conversation.modified_at, enrichedLink.linkedAt ?? null),
        runtime: normalizeAiConversationRuntime(recordedLink.conversationId, conversation, observedAt),
        contextHealth,
      }
    } catch (shutdownError) {
      throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
      const archiveState = await archive
      return {
        ...archiveState,
        ...recordedLink,
        workspaceBinding,
        homeMachineLabel: machineLabel(recordedLink.homeMachineId),
        homeMachineRole: recordedLink.homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub',
        accessible: true,
        machineOnline,
        liveStatusChecked: true,
        // 보관함에 있다고 확인된 대화는 조회가 실패해도 없어진 대화로 보지 않는다.
        linkMissing: archiveState.archived !== true
          && (shutdownError?.status === 404 || shutdownError?.message === 'AIONUI_CONVERSATION_NOT_FOUND'),
        available: false,
        name: '',
        modifiedAt: null,
        runtime: normalizeAiConversationRuntime(recordedLink.conversationId, null, observedAt),
        contextHealth: compact ? undefined : assessAiConversationContextHealth({
          conversationId: recordedLink.conversationId,
          runtimeState: 'unknown',
          conversationTurnCount: null,
          conversationTurnCountExact: false,
          ...aiConversationDelegationContextStats(recordedLink.conversationId),
        }, observedAt),
      }
    }
  }))
  conversations.sort((first, second) => String(second.startedAt ?? second.linkedAt ?? '')
    .localeCompare(String(first.startedAt ?? first.linkedAt ?? '')))
  return {
    mapId,
    cardId,
    latestConversationId: card.data?.aiConversationId ?? null,
    primaryConversationId: primaryAiConversationIdFromData(card.data),
    conversations: compact ? conversations : await attachClaudeAccounts(conversations),
  }
}

function fetchAiConversationRuntime(conversationId, fallbackLink = null) {
  const machineId = conversationHomeMachineId(conversationId, fallbackLink)
  const requestKey = `${machineId}:${conversationId}`
  const existing = aiConversationRuntimeRequests.get(requestKey)
  if (existing) return existing
  const request = fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}`, { timeoutMs: 2_500 })
    .finally(() => aiConversationRuntimeRequests.delete(requestKey))
  aiConversationRuntimeRequests.set(requestKey, request)
  return request
}

function aiConversationDelegationContextStats(conversationId, { excludeDelegationId = null, excludeInstructionId = null } = {}) {
  const records = [
    ...[...aiDelegations.values(), ...[...aiRequestReceipts.values()].filter((item) => !aiDelegations.has(item.id))]
      .filter((delegation) => delegation.id !== excludeDelegationId && delegation.targetConversationId === conversationId)
      .map((delegation) => ({ strategy: delegation.strategy, createdAt: delegation.createdAt })),
    ...[...groupDocumentInstructions.values()]
      .filter((instruction) => instruction.id !== excludeInstructionId
        && (instruction.targetConversationId ?? instruction.requestedConversationId) === conversationId)
      .map((instruction) => ({ strategy: instruction.strategy, createdAt: instruction.createdAt })),
  ].sort((first, second) => String(first.createdAt ?? '').localeCompare(String(second.createdAt ?? '')))
  let consecutiveResumeCount = 0
  for (let index = records.length - 1; index >= 0 && records[index].strategy === 'resume'; index -= 1) {
    consecutiveResumeCount += 1
  }
  return { delegationCount: records.length, consecutiveResumeCount }
}

async function fetchAiConversationMessageStatistics(conversationId, machineId) {
  const items = []
  let before = ''
  let pageCount = 0
  let historyComplete = false
  let latestPageHasMoreAfter = false
  try {
    for (let pageIndex = 0; pageIndex < 10; pageIndex += 1) {
      const query = new URLSearchParams({
        limit: '200',
        content_mode: 'compact',
        ...(before ? { before } : {}),
      })
      const page = await fetchAionUiOn(
        machineId,
        `/api/conversations/${encodeURIComponent(conversationId)}/messages?${query}`,
        { timeoutMs: 5_000 },
      )
      if (!Array.isArray(page?.items)) {
        if (pageCount === 0) return { conversationTurnCount: null, conversationTurnCountExact: false }
        break
      }
      pageCount += 1
      items.push(...page.items)
      if (pageIndex === 0) latestPageHasMoreAfter = page.has_more_after === true
      if (page.has_more_before !== true) {
        historyComplete = !latestPageHasMoreAfter
        break
      }
      const nextBefore = String(page.oldest_cursor ?? '').trim()
      if (!nextBefore || nextBefore === before) break
      before = nextBefore
    }
  } catch (shutdownError) {
    throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
    if (pageCount === 0) return { conversationTurnCount: null, conversationTurnCountExact: false }
  }
  return summarizeAiConversationMessages(items, { historyComplete, pageCount })
}

async function inspectAiConversationContextHealth(
  conversationId,
  conversation = null,
  machineId = conversationHomeMachineId(conversationId),
  exclusions = {},
  linkedModelId = '',
) {
  const resolvedConversation = conversation ?? await fetchAiConversationRuntime(conversationId)
  const runtime = normalizeAiConversationRuntime(conversationId, resolvedConversation)
  const [usage, messages] = await Promise.all([
    fetchAionUiOn(machineId, `/api/conversations/${encodeURIComponent(conversationId)}/usage`, { timeoutMs: 2_500 })
      .catch(() => null),
    fetchAiConversationMessageStatistics(conversationId, machineId),
  ])
  const contextHealth = assessAiConversationContextHealth({
    conversationId,
    modifiedAt: normalizedIsoDate(resolvedConversation?.modified_at, null),
    runtimeState: runtime.state,
    usage,
    ...messages,
    ...aiConversationDelegationContextStats(conversationId, exclusions),
  })
  return applyAiConversationDelegationModelPolicy(contextHealth, {
    linkedModelId,
    runtimeModelId: resolvedConversation?.extra?.current_model_id,
  })
}

// 문맥 기준 재사용이 OFF이면 개선 전처럼 요청의 contextOverride를 모르는 필드로 무시한다(검증·서명·기록 없음).
function requestedAiConversationContextOverride(body) {
  return AI_CONVERSATION_CONTEXT_REUSE_GUARD_ENABLED ? normalizeAiConversationContextOverride(body.contextOverride) : null
}

function aiDelegationContextReasonCode(code) {
  return {
    MODEL_BLOCKED: 'AI_DELEGATION_CONVERSATION_MODEL_BLOCKED',
    SATURATED: 'AI_DELEGATION_CONVERSATION_CONTEXT_SATURATED',
    OVERRIDE_LIMIT: 'AI_DELEGATION_CONVERSATION_CONTEXT_OVERRIDE_LIMIT',
  }[code] ?? 'AI_DELEGATION_CONVERSATION_CONTEXT_UNKNOWN'
}

function groupDocumentInstructionContextReasonCode(code) {
  return {
    MODEL_BLOCKED: 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_MODEL_BLOCKED',
    OVERRIDE_LIMIT: 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_CONTEXT_OVERRIDE_LIMIT',
  }[code] ?? 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_CONTEXT_UNAVAILABLE'
}

function resolveAiConversationDisplay(conversationId, machineId = conversationHomeMachineId(conversationId)) {
  return resolveConversationDisplay(conversationId, (id) => fetchAionUiOn(
    machineId,
    `/api/conversations/${encodeURIComponent(id)}`,
    { timeoutMs: 2_500 },
  ))
}

function resolveAiConversationSource(conversationId, sourceMachineId, targetMachineId) {
  return resolveConversationSource(conversationId, {
    sourceMachineId,
    targetMachineId,
    readConversation: (id) => fetchAionUiOn(sourceMachineId, `/api/conversations/${encodeURIComponent(id)}`, { timeoutMs: 2_500 }),
    createConversationUrl: (id) => createAionUiConversationWebUrl(aionUiWebBaseUrlForMachine(sourceMachineId), id),
  })
}

function refreshAiConversationRuntimeForMap(mapId, suppliedRuntimeSnapshots = null, forceSnapshots = false) {
  const existing = aiConversationRuntimeRefreshes.get(mapId)
  if (existing) return existing

  const refresh = (async () => {
    const map = await readMapProjection(mapId, {}, (value) => value.runtime)
    const targets = map && !map.trashedAt
      ? map.nodes.flatMap((node) => {
          const conversations = aiConversationLinksFromData(node.data).map((link) => ({
            conversationId: link.conversationId,
            homeMachineId: conversationHomeMachineId(link.conversationId, link),
          }))
          return conversations.length > 0 ? [{ nodeId: node.id, conversations }] : []
        })
      : []
    const machineIds = [...new Set(targets.flatMap((target) => target.conversations.map((item) => item.homeMachineId)))]
    const runtimeSnapshots = suppliedRuntimeSnapshots ?? new Map(await Promise.all(machineIds.map(async (machineId) => [
      machineId,
      await fetchAiConversationRuntimeSnapshot(machineId, forceSnapshots),
    ])))
    if (deletedAiDocumentIds.has(mapId)) return []
    const targetKeys = new Set(targets.map((target) => conversationAttributionKey(mapId, target.nodeId)))
    const prefix = `${mapId}:`

    for (const [key] of aiConversationRuntimeStates) {
      if (!key.startsWith(prefix) || targetKeys.has(key)) continue
      aiConversationRuntimeStates.delete(key)
      broadcastAiConversationRuntime(mapId, key.slice(prefix.length), null)
    }

    for (const target of targets) {
      const key = conversationAttributionKey(mapId, target.nodeId)
      if (target.conversations.some((item) => runtimeSnapshots.get(item.homeMachineId)?.retainPrevious)) continue
      const runtime = aggregateAiConversationRuntime(target.conversations.map(({ conversationId, homeMachineId }) => {
        const runtimeSnapshot = runtimeSnapshots.get(homeMachineId) ?? {
          available: false,
          observedAt: new Date().toISOString(),
          runtimes: new Map(),
        }
        return runtimeSnapshot.runtimes.get(conversationId)
          ?? (runtimeSnapshot.available
            ? inactiveAiConversationRuntime(conversationId, runtimeSnapshot.observedAt)
            : unavailableAiConversationRuntime(conversationId, runtimeSnapshot.observedAt))
      }))
      if (!runtime) continue
      const previous = aiConversationRuntimeStates.get(key)
      aiConversationRuntimeStates.set(key, runtime)
      if (!sameAiConversationRuntime(previous, runtime)) {
        broadcastAiConversationRuntime(mapId, target.nodeId, runtime)
      }
    }

    updateAiConversationRuntimeSummary(mapId)
    return aiConversationRuntimeSnapshot(mapId)
  })().finally(() => aiConversationRuntimeRefreshes.delete(mapId))

  aiConversationRuntimeRefreshes.set(mapId, refresh)
  return refresh
}

function refreshAiConversationRuntimeLibrary(forceSnapshot = false) {
  if (aiConversationRuntimeLibraryRefresh) return aiConversationRuntimeLibraryRefresh
  const refresh = (async () => {
    const maps = await listMaps()
    const mapIds = maps.map((map) => map.id)
    const mapIdSet = new Set(mapIds)
    await Promise.allSettled(mapIds.map((mapId) => refreshAiConversationRuntimeForMap(mapId, null, forceSnapshot)))
    for (const mapId of aiConversationRuntimeSummaries.keys()) {
      if (!mapIdSet.has(mapId)) clearAiConversationRuntimeMap(mapId)
    }
    return mapIds.map(aiConversationRuntimeSummary)
  })().finally(() => {
    aiConversationRuntimeLibraryRefresh = null
  })
  aiConversationRuntimeLibraryRefresh = refresh
  return refresh
}

async function refreshVisibleAiConversationRuntimes() {
  if (eventClients.size === 0) return
  await refreshAiConversationRuntimeLibrary(true)
}

function readAionUiMessageContent(message) {
  const content = message?.content
  if (typeof content === 'string') return content
  if (content && typeof content === 'object' && typeof content.content === 'string') return content.content
  try {
    return JSON.stringify(content ?? {}, null, 2)
  } catch {
    return String(content ?? '')
  }
}

function aionUiMessageRoleLabel(message) {
  if (message?.position === 'right') return '사용자'
  if (message?.position === 'left') return '어시스턴트'
  return '시스템'
}

function buildAionUiConversationTranscript(conversation, messages, exportedAt = new Date().toISOString()) {
  const lines = [
    `대화: ${conversation?.name || '대화'}`,
    `대화 ID: ${conversation?.id ?? ''}`,
    `내보낸 시각: ${exportedAt}`,
    `유형: ${conversation?.type ?? ''}`,
    '',
  ]
  const exportableMessages = messages.filter((message) => message?.type === 'text' || message?.type === 'tips')
  for (const message of exportableMessages) {
    lines.push(`${aionUiMessageRoleLabel(message)}:`)
    lines.push(readAionUiMessageContent(message))
    lines.push('')
  }
  if (exportableMessages.length === 0) {
    lines.push('메시지가 없습니다')
    lines.push('')
  }
  return {
    transcript: lines.join('\n').trimEnd(),
    exportedMessageCount: exportableMessages.length,
  }
}

function normalizeAionUiOption(option) {
  return {
    id: String(option?.value ?? option?.id ?? ''),
    label: String(option?.name ?? option?.label ?? option?.value ?? option?.id ?? ''),
    description: typeof option?.description === 'string' ? option.description : '',
  }
}

// Claude 멀티 계정: 실행 머신별 계정 목록(30초 캐시). 계정이 1개면 빈 목록이다.
const claudeAccountCatalogCache = new Map()
async function claudeAccountCatalog(machineId) {
  const cached = claudeAccountCatalogCache.get(machineId)
  if (cached && cached.expiresAt > Date.now()) return cached.value
  const value = new Map()
  try {
    const agents = await fetchAionUiOn(machineId, '/api/agents/management')
    for (const agent of Array.isArray(agents) ? agents : []) {
      const accounts = normalizeClaudeAccounts(agent)
      if (accounts) value.set(String(agent.id), accounts)
    }
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
  }
  claudeAccountCatalogCache.set(machineId, { value, expiresAt: Date.now() + 30_000 })
  return value
}

/**
 * 대화 목록에 계정 번호를 붙인다. 계정이 1개인 머신의 대화는 그대로 둔다.
 * 연결 목록(view=linked)처럼 머신에 묻지 않는 응답을 늦추지 않도록, 이미 상세 조회에
 * 성공한 대화의 머신만 조회한다.
 */
async function attachClaudeAccounts(conversations) {
  const machineIds = [...new Set(conversations
    .filter((conversation) => conversation.liveStatusChecked && conversation.available && conversation.agent?.id)
    .map((conversation) => conversation.homeMachineId || machineRegistry.mainMachineId))]
  if (machineIds.length === 0) return conversations
  const catalogs = new Map(await Promise.all(machineIds.map(async (machineId) => [machineId, await claudeAccountCatalog(machineId)])))
  return conversations.map((conversation) => {
    const catalog = catalogs.get(conversation.homeMachineId || machineRegistry.mainMachineId)
    const account = findClaudeAccount(catalog?.get(conversation.agent?.id), conversation.claudeAccountId)
    return account ? { ...conversation, claudeAccount: account } : conversation
  })
}

function normalizeAionUiAgent(agent, providers) {
  const rawConfigOptions = agent?.config_options
  const configOptions = Array.isArray(rawConfigOptions)
    ? rawConfigOptions
    : Array.isArray(rawConfigOptions?.config_options) ? rawConfigOptions.config_options : []
  const modelOption = configOptions.find((option) => option.category === 'model')
  const modeOption = configOptions.find((option) => option.category === 'mode')
  const thoughtOption = configOptions.find((option) => option.category === 'thought_level')
  const availableModels = Array.isArray(agent?.available_models?.available_models)
    ? agent.available_models.available_models.map(normalizeAionUiOption)
    : Array.isArray(modelOption?.options) ? modelOption.options.map(normalizeAionUiOption) : []
  const availableModes = Array.isArray(agent?.available_modes?.available_modes)
    ? agent.available_modes.available_modes.map(normalizeAionUiOption)
    : Array.isArray(modeOption?.options) ? modeOption.options.map(normalizeAionUiOption) : []
  const providerModels = agent?.agent_type === 'aionrs'
    ? providers.flatMap((provider) => (Array.isArray(provider.models) ? provider.models : []).map((model) => ({
        id: String(model),
        label: String(model),
        description: String(provider.name ?? ''),
        providerId: String(provider.id),
      })))
    : []

  return {
    id: String(agent.id),
    name: String(agent.name ?? agent.id),
    icon: typeof agent.icon === 'string' ? `${activeAionUiBaseUrl}${agent.icon}` : null,
    backend: String(agent.backend ?? agent.agent_type ?? ''),
    status: String(agent.status ?? 'unknown'),
    ...(normalizeClaudeAccounts(agent) ? { claudeAccounts: normalizeClaudeAccounts(agent) } : {}),
    models: availableModels.length > 0 ? availableModels : providerModels,
    defaultModelId: String(
      agent?.available_models?.current_model_id
      ?? modelOption?.currentValue
      ?? modelOption?.current_value
      ?? providerModels[0]?.id
      ?? '',
    ),
    modes: availableModes,
    defaultMode: String(
      agent?.available_modes?.current_mode_id
      ?? modeOption?.currentValue
      ?? modeOption?.current_value
      ?? availableModes[0]?.id
      ?? '',
    ),
    thoughtLevels: Array.isArray(thoughtOption?.options) ? thoughtOption.options.map(normalizeAionUiOption) : [],
    defaultThoughtLevel: String(thoughtOption?.currentValue ?? thoughtOption?.current_value ?? ''),
  }
}

function normalizeAionUiSkills(skills) {
  return (Array.isArray(skills) ? skills : []).map((skill) => ({
    id: String(skill.name),
    name: String(skill.name),
    description: String(skill.description ?? ''),
    autoInject: skill.is_auto_inject === true,
  }))
}

function normalizeAionUiMcpServers(mcpServers) {
  return (Array.isArray(mcpServers) ? mcpServers : [])
    .filter((server) => server?.enabled !== false)
    .map((server) => ({
      id: String(server.id),
      name: String(server.name ?? server.id),
      description: String(server.description ?? ''),
      toolCount: Array.isArray(server.tools) ? server.tools.length : 0,
      required: String(server.name ?? '').toLowerCase() === 'mindnprogress',
    }))
}

function aiConversationSelectionSnapshot(body, agent, model, skills, mcpServers) {
  const enabledSkillIds = new Set(Array.isArray(body.enabledSkillIds) ? body.enabledSkillIds.map(String) : [])
  const disabledBuiltinSkillIds = new Set(Array.isArray(body.disabledBuiltinSkillIds) ? body.disabledBuiltinSkillIds.map(String) : [])
  const selectedMcpIds = new Set(Array.isArray(body.mcpIds) ? body.mcpIds.map(String) : [])
  const mode = agent.modes.find((item) => item.id === String(body.mode ?? ''))
  const thoughtLevel = agent.thoughtLevels.find((item) => item.id === String(body.thoughtLevel ?? ''))
  return {
    agent: { id: agent.id, label: agent.name },
    model: { id: model.id, label: model.label },
    providerId: model.providerId ?? null,
    ...(mode ? { mode: { id: mode.id, label: mode.label } } : {}),
    ...(thoughtLevel ? { thoughtLevel: { id: thoughtLevel.id, label: thoughtLevel.label } } : {}),
    skills: skills
      .filter((skill) => skill.autoInject ? !disabledBuiltinSkillIds.has(skill.id) : enabledSkillIds.has(skill.id))
      .map((skill) => ({ id: skill.id, label: skill.name })),
    mcpServers: mcpServers
      .filter((server) => server.required || selectedMcpIds.has(server.id))
      .map((server) => ({ id: server.id, label: server.name })),
    workspace: String(body.workspace ?? '').trim().slice(0, 4_096) || null,
    requestPreview: String(body.requestPreview ?? '').replace(/\s+/g, ' ').trim().slice(0, 240) || null,
  }
}

function cleanAionUiValue(value) {
  return String(value ?? '').replace(/\[[0-9;]*m\]?/g, '').trim()
}

function normalizedIsoDate(value, fallback = new Date().toISOString()) {
  const numericValue = typeof value === 'number' || /^\d+$/.test(String(value ?? '')) ? Number(value) : Number.NaN
  const timestamp = Number.isFinite(numericValue)
    ? (numericValue < 1_000_000_000_000 ? numericValue * 1000 : numericValue)
    : Date.parse(String(value ?? ''))
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : fallback
}

async function repairUnspecifiedConversationComments(attribution, replaceableAuthorNames = []) {
  return withDocument(attribution.mapId, async () => {
  if (documentReconstruction?.isUnavailable(attribution.mapId)) return 0
  const comments = await listComments(attribution.mapId)
  const linkedAt = Date.parse(attribution.linkedAt)
  const actor = publicUser(attributionUser(attribution))
  const replaceableNames = new Set([integrationUser.name, ...replaceableAuthorNames].filter(Boolean))
  const repaired = []
  const nextComments = comments.map((comment) => {
    const createdAt = Date.parse(comment.createdAt)
    if (comment.nodeId !== attribution.cardId
      || comment.author?.id !== integrationUser.id
      || !replaceableNames.has(comment.author?.name)
      || (Number.isFinite(linkedAt) && (!Number.isFinite(createdAt) || createdAt < linkedAt))) {
      return comment
    }
    const next = { ...comment, author: actor }
    repaired.push(next)
    return next
  })
  if (repaired.length === 0) return 0
  await writeStoredArray(commentFileForMap(attribution.mapId), nextComments)
  for (const comment of repaired) {
    broadcastEvent({ type: 'comment-changed', mapId: attribution.mapId, nodeId: attribution.cardId, action: 'updated', comment })
  }
  return repaired.length
  })
}

async function repairUnspecifiedConversationNotifications(attribution) {
  const files = await readdir(notificationsDirectory).catch((error) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  const keys = [...new Set([...users.map((user) => user.id), ...files.filter((file) => file.endsWith('.json')).map((file) => file.slice(0, -5))])]
    .map((id) => `notification:${id}`)
  return withResources([`doc:${attribution.mapId}`, ...keys], () => storageChanges.run(async () => {
  const linkedAt = Date.parse(attribution.linkedAt)
  const attributableComments = new Map((await listComments(attribution.mapId, attribution.cardId))
    .filter((comment) => {
      const createdAt = Date.parse(comment.createdAt)
      return comment.author?.name === attribution.authorName
        && (!Number.isFinite(linkedAt) || (Number.isFinite(createdAt) && createdAt >= linkedAt))
    })
    .map((comment) => [comment.id, comment]))
  if (attributableComments.size === 0) return 0

  const notificationEntries = await readdir(notificationsDirectory, { withFileTypes: true }).catch((error) => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  let repairedCount = 0
  for (const entry of notificationEntries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const filePath = path.join(notificationsDirectory, entry.name)
    const notifications = await readStoredArray(filePath).catch((error) => {
      console.warn('[AI conversation notification recovery]', JSON.stringify({ file: entry.name, error: error?.message ?? String(error) }))
      return null
    })
    if (!notifications) continue
    const repaired = []
    const removed = []
    const updated = notifications.flatMap((notification) => {
      const comment = attributableComments.get(notification.commentId)
      if (!comment
        || notification.mapId !== attribution.mapId
        || notification.nodeId !== attribution.cardId
        || notification.actor?.id !== integrationUser.id
        || notification.actor?.name !== integrationUser.name) {
        return [notification]
      }
      if (notification.userId === comment.author.id) {
        removed.push(notification)
        return []
      }
      const next = { ...notification, actor: comment.author }
      repaired.push(next)
      return [next]
    })
    if (repaired.length === 0 && removed.length === 0) continue
    await writeStoredArray(filePath, updated)
    repairedCount += repaired.length + removed.length
    for (const notification of repaired) broadcastNotification(notification)
    const removedByUser = new Map()
    for (const notification of removed) {
      const userNotifications = removedByUser.get(notification.userId) ?? []
      userNotifications.push(notification)
      removedByUser.set(notification.userId, userNotifications)
    }
    for (const [userId, userNotifications] of removedByUser) {
      broadcastEvent({
        type: 'notifications-removed',
        userId,
        notificationIds: userNotifications.map((notification) => notification.id),
      }, (client) => client.user.id === userId)
    }
  }
  return repairedCount
  }))
}

async function resolveConversationAttribution(
  mapId,
  cardId,
  conversationId,
  startedBy = null,
  fallback = null,
  { inferStartedBy = true } = {},
) {
  const homeMachineId = conversationHomeMachineId(conversationId, fallback)
  const [conversation, agents, providers] = await Promise.all([
    fetchAionUiOn(homeMachineId, `/api/conversations/${encodeURIComponent(conversationId)}`),
    fetchAionUiOn(homeMachineId, '/api/agents/management'),
    fetchAionUiOn(homeMachineId, '/api/providers'),
  ])
  if (!conversation || conversation.id !== conversationId) throw new Error('AIONUI_CONVERSATION_NOT_FOUND')

  const normalizedAgents = (Array.isArray(agents) ? agents : [])
    .filter((agent) => agent?.enabled !== false && agent?.installed === true)
    .map((agent) => normalizeAionUiAgent(agent, Array.isArray(providers) ? providers.filter((item) => item?.enabled !== false) : []))
  const agentId = cleanAionUiValue(conversation?.extra?.agent_id) || cleanAionUiValue(fallback?.agentId)
  const modelId = cleanAionUiValue(conversation?.extra?.current_model_id) || cleanAionUiValue(fallback?.modelId)
  const agent = normalizedAgents.find((candidate) => cleanAionUiValue(candidate.id) === agentId)
  const model = agent?.models.find((candidate) => cleanAionUiValue(candidate.id) === modelId)
  const agentName = cleanAionUiValue(agent?.name) || cleanAionUiValue(fallback?.agentName) || agentId
  const modelName = cleanAionUiValue(model?.label) || cleanAionUiValue(fallback?.modelName) || modelId
  if (!agentId || !modelId || !agentName || !modelName) throw new Error('AIONUI_ATTRIBUTION_NOT_FOUND')

  let resolvedStartedBy = startedBy || fallback?.startedBy || null
  const authorName = formatAiAuthorName(agentName, modelName,
    findClaudeAccount(agent?.claudeAccounts, cleanAionUiValue(conversation?.extra?.claude_account_id)))
  if (!resolvedStartedBy && inferStartedBy) {
    const comments = await listComments(mapId)
    const previousAuthor = [...comments].reverse().find((comment) => comment.nodeId === cardId
      && comment.author?.name === authorName
      && users.some((candidate) => candidate.id === comment.author.id && candidate.active !== false && canEdit(candidate)))
    resolvedStartedBy = previousAuthor?.author.id ?? null
  }

  return {
    mapId,
    cardId,
    conversationId,
    homeMachineId,
    authorName,
    agentId,
    agentName,
    modelId,
    modelName,
    providerId: cleanAionUiValue(model?.providerId) || cleanAionUiValue(fallback?.providerId) || null,
    startedBy: resolvedStartedBy,
    linkedAt: normalizedIsoDate(conversation.created_at, fallback?.linkedAt),
    refreshedAt: new Date().toISOString(),
  }
}

async function refreshConversationAttribution(mapId, cardId, conversationId, startedBy = null, fallback = null, { makeCurrent = true, resolvedAttribution } = {}) {
  const attribution = resolvedAttribution ?? await resolveConversationAttribution(mapId, cardId, conversationId, startedBy, fallback)
  return withAiResources([mapId], async () => {
  const current = await readMap(mapId)
  if (!current || current.trashedAt || current.archivedAt || !current.nodes.some((node) => node.id === cardId)) throw storageResourceError('CARD_NOT_FOUND', '귀속을 보정할 현재 카드를 찾을 수 없습니다.')
  if (makeCurrent) {
    aiConversationAttributions.set(conversationAttributionKey(mapId, cardId), attribution)
    await persistAiConversationAttributions()
  }
  const fallbackModelId = String(fallback?.modelId ?? '')
  const malformedFallbackAuthor = (fallbackModelId.includes('[') || fallbackModelId.includes(']')) ? fallback?.authorName : null
  const repairedComments = await repairUnspecifiedConversationComments(attribution, [malformedFallbackAuthor])
  const repairedNotifications = await repairUnspecifiedConversationNotifications(attribution)
  console.log('[AI conversation attribution]', JSON.stringify({
    source: fallback ? 'conversation-linked' : 'conversation-recovered',
    mapId,
    cardId,
    conversationId,
    authorName: attribution.authorName,
    repairedComments,
    repairedNotifications,
  }))
  return { attribution, repairedComments, repairedNotifications }
  })
}

async function recoverLinkedConversationAttributions() {
  const summaries = await listMaps()
  const targets = []
  for (const summary of summaries) {
    const map = await readMap(summary.id)
    if (!map || map.trashedAt) continue
    for (const node of map.nodes) {
      const conversationId = cleanAionUiValue(node.data?.aiConversationId)
      if (!conversationId) continue
      const existing = aiConversationAttributions.get(conversationAttributionKey(map.id, node.id))
      targets.push({ mapId: map.id, cardId: node.id, conversationId, existing })
    }
  }

  let recovered = 0
  let repairedComments = 0
  let repairedNotifications = 0
  for (const target of targets) {
    try {
      const map = await readMap(target.mapId)
      if (!map || map.trashedAt
        || cleanAionUiValue(map.nodes.find((node) => node.id === target.cardId)?.data?.aiConversationId) !== target.conversationId) continue
      const result = await refreshConversationAttribution(
        target.mapId,
        target.cardId,
        target.conversationId,
        target.existing?.startedBy,
        target.existing,
      )
      recovered += 1
      repairedComments += result.repairedComments
      repairedNotifications += result.repairedNotifications
    } catch (error) {
      console.warn('[AI conversation attribution recovery]', JSON.stringify({ ...target, error: error?.message ?? String(error) }))
    }
  }
  if (targets.length > 0) {
    console.log(`[AI conversation attribution] 연결 대화 ${targets.length}개 중 AI 작성자 정보 ${recovered}개 복원, 댓글 ${repairedComments}개·알림 ${repairedNotifications}개 보정`)
  }
}

async function loadUsers() {
  const stored = await readStoredArray(usersFile)
  if (stored.length === 0) {
    users = seedUsers
    await persistUsers()
    return true
  }
  users = stored
    .filter((user) => typeof user?.id === 'string' && typeof user?.email === 'string' && ['admin', 'editor', 'viewer'].includes(user.role))
    .map((user) => ({
      ...user,
      mainMachineAllowed: typeof user.mainMachineAllowed === 'boolean' ? user.mainMachineAllowed : user.id === 'user-editor',
      active: user.active !== false,
      passwordHash: Buffer.from(String(user.passwordHash ?? ''), 'hex'),
    }))
    .filter((user) => user.passwordHash.length === 64)
  const adminCreated = !users.some((user) => user.role === 'admin')
  if (adminCreated) users.unshift(seedAdmin)
  if (!users.some((user) => user.id === 'user-public-viewer')) {
    users.push(seedPublicViewer)
  }
  await persistUsers()
  return adminCreated
}

async function invalidateUserSessions(userId, keepToken = null) {
  const keepTokenKey = keepToken ? sessionTokenKey(keepToken) : null
  let persistentSessionRemoved = false
  for (const [tokenKey, session] of sessions) {
    if (session.userId === userId && tokenKey !== keepTokenKey) {
      sessions.delete(tokenKey)
      persistentSessionRemoved ||= Boolean(session.persistent)
    }
  }
  if (persistentSessionRemoved) await persistSessions()
}

function commentFileForMap(mapId) {
  if (!isValidMapId(mapId)) throw new Error('INVALID_MAP_ID')
  return path.join(commentsDirectory, `${mapId}.json`)
}

function notificationFileForUser(userId) {
  if (!users.some((user) => user.id === userId) && userId !== integrationUser.id) throw new Error('INVALID_USER_ID')
  return path.join(notificationsDirectory, `${userId}.json`)
}

function doorayMentionFileForUser(userId) {
  if (!users.some((user) => user.id === userId)) throw new Error('INVALID_USER_ID')
  return path.join(doorayMentionsDirectory, `${userId}.json`)
}

function idleDoorayMentionScan() {
  return { status: 'idle', phase: null, done: 0, total: 0, startedAt: null, finishedAt: null, error: null }
}

function doorayMentionScanState(userId) {
  return doorayMentionScans.get(userId) ?? idleDoorayMentionScan()
}

function normalizeDoorayMentionPreferences(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const since = String(value.since ?? '')
  const until = String(value.until ?? '')
  const validDate = (date) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
    const parsed = new Date(`${date}T00:00:00.000Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
  }
  if (!validDate(since) || !validDate(until) || since > until) return null
  const quickRangeId = value.quickRangeId === null
    ? null
    : doorayMentionQuickRangeIds.has(value.quickRangeId) ? value.quickRangeId : null
  const sortOrder = ['current', 'time-desc', 'time-asc'].includes(value.sortOrder)
    ? value.sortOrder
    : 'current'
  return {
    since,
    until,
    quickRangeId,
    sortOrder,
    includeBody: value.includeBody !== false,
    includeComments: value.includeComments !== false,
    includeAssigned: value.includeAssigned !== false,
    includeCc: value.includeCc !== false,
    unacknowledgedOnly: value.unacknowledgedOnly !== false,
    hiddenKinds: Array.isArray(value.hiddenKinds)
      ? [...new Set(value.hiddenKinds.filter((kind) => DOORAY_MENTION_KINDS.includes(kind)))]
      : [],
  }
}

// 진행 상황은 조회 API로 그대로 읽어 가므로 별도 이벤트는 내보내지 않는다.
function updateDoorayMentionScan(userId, patch) {
  const scan = { ...doorayMentionScanState(userId), ...patch }
  doorayMentionScans.set(userId, scan)
  return scan
}

async function readDoorayMentionState(userId) {
  const stored = await readStoredRecord(doorayMentionFileForUser(userId))
  const record = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {})
  return {
    acknowledgements: record(stored.acknowledgements),
    cache: record(stored.cache),
    items: Array.isArray(stored.items) ? stored.items : [],
    lastScan: stored.lastScan && typeof stored.lastScan === 'object' ? stored.lastScan : null,
    preferences: normalizeDoorayMentionPreferences(stored.preferences),
    selectedProjectIds: Array.isArray(stored.selectedProjectIds)
      ? [...new Set(stored.selectedProjectIds.map((value) => String(value ?? '').trim()).filter(Boolean))]
        .slice(0, doorayMentionProjectLimit)
      : [],
  }
}

async function writeDoorayMentionState(userId, state) {
  await writeStoredRecord(doorayMentionFileForUser(userId), state)
}

function updateDoorayMentionState(userId, updater) {
  const previous = doorayMentionStateWrites.get(userId) ?? Promise.resolve()
  const pending = previous.catch(() => {}).then(async () => {
    const current = await readDoorayMentionState(userId)
    const next = await updater(current)
    await writeDoorayMentionState(userId, next)
    return next
  })
  doorayMentionStateWrites.set(userId, pending)
  const cleanup = () => {
    if (doorayMentionStateWrites.get(userId) === pending) doorayMentionStateWrites.delete(userId)
  }
  void pending.then(cleanup, cleanup)
  return pending
}

function doorayMentionResponse(state, userId) {
  return {
    scan: doorayMentionScanState(userId),
    lastScan: state.lastScan,
    kinds: DOORAY_MENTION_KINDS,
    maxRangeDays: DOORAY_MENTION_MAX_RANGE_DAYS,
    preferences: state.preferences,
    items: mergeDoorayMentionAcks(state.items, state.acknowledgements),
  }
}

async function runDoorayMentionScan(userId, options) {
  const state = await readDoorayMentionState(userId)
  let publishedAt = 0
  try {
    const result = await collectDoorayMentions({
      config: await getDoorayApiConfig(),
      since: options.since,
      until: options.until,
      projectIds: options.projectIds,
      includeBody: options.includeBody,
      includeComments: options.includeComments,
      includeAssigned: options.includeAssigned,
      includeCc: options.includeCc,
      webHostname: doorayMentionWebHostname || undefined,
      cache: state.cache,
    }, {
      onProgress: ({ phase, done, total }) => {
        // 업무 하나마다 알리면 너무 잦다. 마지막 진행만 확실히 보내고 나머지는 솎아 낸다.
        const currentTime = Date.now()
        if (done !== total && currentTime - publishedAt < 400) return
        publishedAt = currentTime
        updateDoorayMentionScan(userId, { status: 'running', phase, done, total })
      },
    })
    const items = result.items.slice(0, DOORAY_MENTION_MAX_STORED_ITEMS)
    await updateDoorayMentionState(userId, (latestState) => ({
      ...latestState,
      // 수집 중 사용자가 확인한 항목을 시작 시점의 상태로 덮어쓰지 않는다.
      acknowledgements: pruneDoorayMentionAcks(latestState.acknowledgements),
      cache: result.cache,
      items,
      lastScan: {
        since: result.since,
        until: result.until,
        projectIds: options.projectIds,
        includeBody: options.includeBody,
        includeComments: options.includeComments,
        includeAssigned: options.includeAssigned,
        includeCc: options.includeCc,
        webHostname: result.webHostname,
        projectCount: result.projectCount,
        scannedPostCount: result.scannedPostCount,
        itemCount: result.items.length,
        requestCount: result.requestCount,
        throttledCount: result.throttledCount,
        failureCount: result.failureCount,
        startedAt: result.startedAt,
        finishedAt: result.finishedAt,
      },
    }))
    updateDoorayMentionScan(userId, {
      status: 'idle',
      phase: 'done',
      done: result.scannedPostCount,
      total: result.scannedPostCount,
      finishedAt: result.finishedAt,
      error: null,
    })
  } catch (error) {
    updateDoorayMentionScan(userId, {
      status: 'failed',
      error: error instanceof DoorayTaskError ? error.message : 'Dooray 업무 대응 항목을 수집하지 못했습니다.',
      finishedAt: new Date().toISOString(),
    })
    if (!(error instanceof DoorayTaskError)) console.error('[dooray-mentions] 수집 실패', error)
  }
}

const commentReads = createDocumentReadStore({ fileForId: commentFileForMap })
async function readCommentProjection(mapId, select) {
  if (storageResources.isQuarantined(`doc:${mapId}`)) throw storageResourceError('RECOVERY_REQUIRED', '저장 복구가 필요한 문서입니다.')
  if (!storageResources.holds(`doc:${mapId}`, 'read')) return withResources([{ key: `doc:${mapId}`, mode: 'read' }], () => readCommentProjection(mapId, select))
  if (storageChanges.has(commentFileForMap(mapId))) return structuredClone(select(commentProjection(await readStoredArray(commentFileForMap(mapId)), mapId)))
  return await commentReads.select(mapId, 'comments-v1', (items) => commentProjection(items, mapId), select)
    ?? select(commentProjection([], mapId))
}
async function listComments(mapId, nodeId) {
  return readCommentProjection(mapId, (value) => nodeId ? value.byNode[nodeId] ?? [] : value.comments)
}
async function readCommentPage(mapId, nodeId, options, includeDetail) {
  return readCommentProjection(mapId, (value) => {
    const selected = commentPage(nodeId ? value.byNode[nodeId] ?? [] : value.comments, options)
    return { ...selected, items: selected.items.map((comment) => commentForResponse(comment, includeDetail)) }
  })
}

function buildNodeCommentStats(comments) {
  return comments.reduce((stats, comment) => {
    const current = stats[comment.nodeId] ?? { total: 0, unresolved: 0 }
    stats[comment.nodeId] = {
      total: current.total + 1,
      unresolved: current.unresolved + (!comment.parentId && !comment.resolvedAt ? 1 : 0),
    }
    return stats
  }, {})
}

async function resolveReferencesForMap(map) {
  const targets = (map.nodes ?? []).flatMap((node) => {
    const reference = node.data?.reference
    return typeof node.id === 'string'
      && typeof reference?.mapId === 'string'
      && typeof reference?.nodeId === 'string'
      ? [{ localNodeId: node.id, mapId: reference.mapId, nodeId: reference.nodeId }]
      : []
  })
  if (targets.length === 0) return { map, referenceCommentStats: {}, unresolvedReferenceNodeIds: [] }

  const referencesByMap = new Map(await Promise.all(
    [...new Set(targets.map((target) => target.mapId))].map(async (mapId) => {
      try {
        const ids = new Set(targets.filter((target) => target.mapId === mapId).map((target) => target.nodeId))
        const referencedMap = await readMapProjection(mapId, {}, ({ map }) => ({
          ...mapFields(map), nodes: map.nodes.filter((node) => ids.has(node.id)),
        }))
        if (!referencedMap || referencedMap.trashedAt) return [mapId, { map: null, stats: {} }]
        const stats = await readCommentProjection(mapId, (value) => Object.fromEntries([...ids].map((id) => [id, value.stats[id]])))
        return [mapId, { map: referencedMap, stats }]
      } catch {
        return [mapId, { map: null, stats: {} }]
      }
    }),
  ))

  const targetByLocalNodeId = new Map(targets.map((target) => [target.localNodeId, target]))
  const unresolvedReferenceNodeIds = []
  const resolvedNodes = map.nodes.map((node) => {
    const target = targetByLocalNodeId.get(node.id)
    if (!target) return node
    const referencedMap = referencesByMap.get(target.mapId)?.map
    const sourceNode = referencedMap?.nodes.find((candidate) => candidate.id === target.nodeId)
    if (!sourceNode) {
      unresolvedReferenceNodeIds.push(node.id)
      return node
    }
    return {
      ...node,
      data: projectReferenceNodeData(node.data, sourceNode.data),
    }
  })
  const referenceCommentStats = Object.fromEntries(targets.map((target) => [
    target.localNodeId,
    referencesByMap.get(target.mapId)?.stats[target.nodeId] ?? { total: 0, unresolved: 0 },
  ]))

  return {
    map: { ...map, nodes: resolvedNodes },
    referenceCommentStats,
    unresolvedReferenceNodeIds,
  }
}

async function readSelectedDocument(request, response, mapId, url) {
  const readCard = url.searchParams.get('readCard')
  const view = url.searchParams.get('mcpView') ?? 'full'
  const cardIds = url.searchParams.has('cardId') ? url.searchParams.getAll('cardId') : undefined
  if (!DOCUMENT_VIEWS.includes(view) || (cardIds && (view !== 'outline' || cardIds.length > 50)) || readCard === '' || readCard?.length > 120) {
    return sendJson(response, 400, { error: '조회 범위를 확인하세요.', reasonCode: 'DOCUMENT_VIEW_ARGUMENT_INVALID' })
  }
  const metadata = await readMapProjection(mapId, {}, ({ map }) => ({ fields: mapFields(map),
    nodeIds: map.nodes.map((node) => node.id), targets: referenceTargets(map, readCard) }))
  if (!metadata || metadata.fields.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
  if (readCard && !metadata.nodeIds.includes(readCard)) return sendJson(response, 404, { error: `카드를 찾을 수 없습니다: ${readCard}` })
  if (cardIds?.some((id) => !metadata.nodeIds.includes(id))) return sendJson(response, 400, {
    error: 'cardIds에 문서에 없는 카드 ID가 있습니다.', reasonCode: 'DOCUMENT_CARD_NOT_FOUND',
    details: { mapId, missingCardIds: cardIds.filter((id) => !metadata.nodeIds.includes(id)) },
  })
  const resolved = await resolveReferencesForMap({ nodes: metadata.targets.map((target) => ({
    id: target.localNodeId, data: { reference: { mapId: target.mapId, nodeId: target.nodeId } },
  })) })
  const resolvedById = new Map(resolved.map.nodes.map((node) => [node.id, node]))
  const unresolved = new Set(resolved.unresolvedReferenceNodeIds)
  const documentGroups = await readDocumentGroupsSnapshot([mapId])
  const delegationOrigin = await resolveOrRememberDelegationSource(integrationRequestScope(request), mapId,
    { nodes: metadata.nodeIds.map((id) => ({ id })) })
  const fields = { ...documentGroupFields(documentGroups[0]), documentGroups,
    referenceCommentStats: resolved.referenceCommentStats, unresolvedReferenceNodeIds: resolved.unresolvedReferenceNodeIds,
    ...(delegationOrigin ? { delegationOrigin } : {}) }
  const options = { view, cardIds, publicBaseUrl,
    ...(url.searchParams.has('knownVersion') ? { knownVersion: Number(url.searchParams.get('knownVersion')) } : {}),
    ...(url.searchParams.has('ifNoneMatch') ? { ifNoneMatch: url.searchParams.get('ifNoneMatch') } : {}),
    imageAccessOf: (id, node) => imageCardLocalAccess(dataDirectory, id, node) }
  const selectionKey = createHash('sha256').update(JSON.stringify([readCard, view, cardIds, fields, options, resolved.map])).digest('hex')
  const result = await readMapProjection(mapId, {}, ({ map }) => {
    const nodes = (readCard ? map.nodes.filter((node) => node.id === readCard) : map.nodes).map((node) => {
      const source = resolvedById.get(node.id)
      return source && !unresolved.has(node.id) ? { ...node, data: projectReferenceNodeData(node.data, source.data) } : node
    })
    const selected = { map: { ...map, nodes, ...(readCard ? { edges: [] } : {}) }, ...fields }
    return readCard ? selected : buildDocumentView(selected, options)
  }, selectionKey)
  if (!readCard) return sendJson(response, 200, result)
  const page = await readCommentPage(mapId, readCard, {
    offset: Math.max(0, Number.parseInt(url.searchParams.get('commentOffset') ?? '0', 10) || 0),
    limit: Math.max(1, Math.min(100, Number.parseInt(url.searchParams.get('commentLimit') ?? '20', 10) || 20)),
    order: url.searchParams.get('commentOrder') === 'asc' ? 'asc' : 'desc',
  }, url.searchParams.get('includeCommentDetail') === 'true')
  return sendJson(response, 200, { ...result, publicBaseUrl, comments: page.items, commentsPage: page.page })
}

function mentionedUsers(text) {
  return users.filter((candidate) => candidate.active !== false && !isPublicViewer(candidate) && text.includes(`@${candidate.name}`))
}

function notificationPublicView(notification) {
  return withAiDelegationNotificationStatus(notification, aiDelegations, aiRequestReceipts)
}

async function listNotifications(userId) {
  return withResources([{ key: `notification:${userId}`, mode: 'read' }], async () => {
  let notifications
  try {
    notifications = await readStoredArray(notificationFileForUser(userId))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    console.warn(`[Notifications] 손상된 알림 파일을 빈 목록으로 처리합니다: ${userId}`)
    notifications = []
  }
  return notifications
    .filter((notification) => notification?.userId === userId && notification.type !== AI_DELEGATION_COMPLETION_NOTIFICATION_TYPE)
    .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)))
    .slice(0, 200)
  })
}

function reportRejectedSideEffects(results, label) {
  for (const result of results) {
    if (result.status === 'rejected') console.error(`[${label}]`, result.reason)
  }
}

async function createNotification(user, payload) {
  if (storageChanges.effect('notification', user.id, { user, payload })) return null
  return withResources([`notification:${user.id}`], () => storageChanges.run(async () => {
  const notifications = await listNotifications(user.id)
  if (payload.dedupeKey) {
    const existing = notifications.find((notification) => notification.dedupeKey === payload.dedupeKey)
    if (existing) return existing
  }
  const notification = {
    id: storageChanges.current()?.effectId ? `notification-${storageDigest(storageChanges.current().effectId).slice(0, 32)}`
      : `notification-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
    userId: user.id,
    createdAt: new Date().toISOString(),
    readAt: null,
    ...payload,
  }
  await writeStoredArray(notificationFileForUser(user.id), [notification, ...notifications].slice(0, 200))
  broadcastNotification(notification)
  return notification
  }))
}

function seoulDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${value.year}-${value.month}-${value.day}`
}

function dateSerial(dateValue) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateValue ?? ''))
  return match ? Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000) : null
}

async function ensureScheduleNotifications(user) {
  if (user.role !== 'editor' || user.active === false) return
  const key = () => `${scheduleRevision}:${seoulDateString()}:${user.role}:${user.active}`
  for (let retry = 0; retry < 3; retry++) {
    const stamp = key()
    const existing = scheduleChecks.get(user.id)
    if (existing?.stamp === stamp) { await existing.pending; if (stamp === key()) return; continue }
    const pending = scanScheduleNotifications(user)
    const entry = { stamp, pending }
    scheduleChecks.delete(user.id); scheduleChecks.set(user.id, entry)
    while (scheduleChecks.size > 128) scheduleChecks.delete(scheduleChecks.keys().next().value)
    try { await pending } catch (error) { if (scheduleChecks.get(user.id) === entry) scheduleChecks.delete(user.id); throw error }
    if (stamp === key()) return
  }
  throw Object.assign(storageResourceError('STORAGE_PROCESSING', '일정 변경 중입니다. 다시 조회하세요.'), { status: 503, outcome: 'processing' })
}

async function scanScheduleNotifications(user) {
  if (user.role !== 'editor' || user.active === false) return
  const today = seoulDateString()
  const todaySerial = dateSerial(today)
  const notifications = await listNotifications(user.id)
  const dedupeKeys = new Set(notifications.map((notification) => notification.dedupeKey).filter(Boolean))
  const maps = await listMaps()

  for (const summary of maps) {
    await withDocument(summary.id, async () => {
    const map = await readMapProjection(summary.id, {}, ({ map }) => ({
      ...mapFields(map), nodes: map.nodes.filter((node) => node.data?.isWork && node.data.assigneeId === user.id)
        .map((node) => ({ id: node.id, data: { label: node.data.label, dueDate: node.data.dueDate,
          progress: node.data.progress, status: node.data.status, isWork: node.data.isWork, assigneeId: node.data.assigneeId } })),
    }))
    if (!map || map.trashedAt || map.archivedAt) return
    for (const node of map.nodes) {
      const dueSerial = dateSerial(node.data?.dueDate)
      const completed = Number(node.data?.progress) >= 100 || node.data?.status === 'done'
      if (!node.data?.isWork || node.data.assigneeId !== user.id || completed || dueSerial === null || todaySerial === null) continue
      const daysUntilDue = dueSerial - todaySerial
      if (daysUntilDue > 3) continue
      const timing = daysUntilDue < 0 ? 'overdue' : daysUntilDue === 0 ? 'today' : 'upcoming'
      const dedupeKey = `schedule:${map.id}:${node.id}:${today}:${timing}`
      if (dedupeKeys.has(dedupeKey)) continue
      const message = daysUntilDue < 0
        ? `마감일이 ${Math.abs(daysUntilDue)}일 지났습니다.`
        : daysUntilDue === 0 ? '오늘이 마감일입니다.' : `마감일까지 ${daysUntilDue}일 남았습니다.`
      await createNotification(user, {
        type: 'schedule',
        mapId: map.id,
        mapTitle: map.title,
        nodeId: node.id,
        nodeLabel: node.data.label,
        message,
        actor: systemUser,
        dedupeKey,
      })
      dedupeKeys.add(dedupeKey)
    }
    })
  }
}

async function createWorkChangeNotifications(existing, map, actor, suppressedNodeIds = new Set()) {
  const previousNodes = new Map((existing?.nodes ?? []).map((node) => [node.id, node]))
  for (const node of map.nodes) {
    if (!node.data?.isWork) continue
    if (suppressedNodeIds.has(node.id)) continue
    const previous = previousNodes.get(node.id)
    const assigneeChanged = previous?.data?.assigneeId !== node.data.assigneeId
    const dueDateChanged = previous?.data?.dueDate !== node.data.dueDate
    const recipient = users.find((candidate) => candidate.id === node.data.assigneeId && candidate.role === 'editor' && candidate.active !== false)
    if (!recipient) continue

    if (assigneeChanged) {
      await createNotification(recipient, {
        type: 'assignment',
        mapId: map.id,
        mapTitle: map.title,
        nodeId: node.id,
        nodeLabel: node.data.label,
        message: node.data.dueDate ? `담당자로 지정되었습니다. 마감일 ${node.data.dueDate}` : '담당자로 지정되었습니다.',
        actor: publicUser(actor),
      })
    } else if (dueDateChanged && node.data.dueDate) {
      await createNotification(recipient, {
        type: 'schedule',
        mapId: map.id,
        mapTitle: map.title,
        nodeId: node.id,
        nodeLabel: node.data.label,
        message: `마감일이 ${node.data.dueDate}(으)로 변경되었습니다.`,
        actor: publicUser(actor),
      })
    }
  }
}

async function createWaitingReleaseNotifications(existing, map, actor, { includeActor = false } = {}) {
  const released = detectReleasedWaitingItems(existing?.nodes, map.nodes)
  for (const release of released) {
    const assignee = users.find((candidate) => candidate.id === release.assigneeId && candidate.role === 'editor' && candidate.active !== false)
    const recipients = (assignee ? [assignee] : users.filter((candidate) => candidate.role === 'editor' && candidate.active !== false))
      .filter((recipient) => includeActor || recipient.id !== actor.id)
    for (const recipient of recipients) {
      await createNotification(recipient, {
        type: 'waiting-released',
        mapId: map.id,
        mapTitle: map.title,
        nodeId: release.nodeId,
        nodeLabel: release.nodeLabel,
        message: `외부 대기 '${release.item.label}'이(가) 해제되었습니다.`,
        actor: publicUser(actor),
      })
    }
  }
}

function isValidRevisionId(revisionId) {
  return /^[a-z0-9-]{8,80}$/.test(revisionId)
}

function revisionDirectoryForMap(mapId) {
  if (!isValidMapId(mapId)) throw new Error('INVALID_MAP_ID')
  return path.join(historyDirectory, mapId)
}

function isValidDailyBackupDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
}

function dailyBackupDirectoryForMap(mapId) {
  if (!isValidMapId(mapId)) throw new Error('INVALID_MAP_ID')
  return path.join(dailyBackupDirectory, mapId)
}

function dailyBackupFileForMap(mapId, date) {
  if (!isValidDailyBackupDate(date)) throw new Error('INVALID_DAILY_BACKUP_DATE')
  return path.join(dailyBackupDirectoryForMap(mapId), `${date}.json`)
}

function mapContentSignature(map) {
  const normalized = normalizeMapForPersistence(map)
  return JSON.stringify({ title: normalized.title, color: normalized.color, nodes: normalized.nodes, edges: normalized.edges })
}

async function archiveMapRevision(map, user, reason) {
  if (!map || !isValidMap(map)) return null
  const revisionId = `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`
  const directory = revisionDirectoryForMap(map.id)
  await mkdir(directory, { recursive: true })
  const revision = {
    id: revisionId,
    mapId: map.id,
    archivedAt: new Date().toISOString(),
    archivedBy: publicUser(user),
    reason,
    map: {
      id: map.id,
      title: map.title,
      color: normalizeMapColor(map.color, defaultMapColor(map.id)),
      nodes: map.nodes,
      edges: map.edges,
      updatedAt: map.updatedAt ?? null,
      updatedBy: map.updatedBy ?? null,
      createdAt: map.createdAt ?? map.updatedAt ?? null,
      createdBy: map.createdBy ?? map.updatedBy ?? null,
      version: map.version ?? 1,
    },
  }
  // 이력은 특정 상황(목록·복원·일일 백업 보정·이미지 정리)에서만 읽으므로 압축해 저장하고 읽을 때 푼다.
  const revisionFile = path.join(directory, compressedRevisionFileName(revisionId))
  const temporaryFile = `${revisionFile}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temporaryFile, encodeRevisionBytes(JSON.stringify(revision)))
  await replaceFileWithRetry(temporaryFile, revisionFile)
  return revision
}

async function readRevisionFile(directory, name) {
  return JSON.parse(decodeRevisionText(name, await readFile(path.join(directory, name))))
}

async function writeDailyBackup(map, user, reason = 'automatic', date = seoulDateString(), { overwrite = true } = {}) {
  if (!map || map.trashedAt || !isValidMap(map) || !isValidDailyBackupDate(date)) return null
  const directory = dailyBackupDirectoryForMap(map.id)
  const backupFile = dailyBackupFileForMap(map.id, date)
  if (reason === 'automatic') {
    const current = await readDailyBackup(map.id, date)
    if (current && Number(current.map.version) >= Number(map.version)) return current
    // 삭제·재구성 이후 오래된 후속 처리가 문서를 되살리지 않는다.
    if (!await readMap(map.id)) return null
  }
  if (!overwrite) {
    try {
      await stat(backupFile)
      return null
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
  }
  await mkdir(directory, { recursive: true })
  const backup = {
    date,
    mapId: map.id,
    backedUpAt: new Date().toISOString(),
    backedUpBy: publicUser(user),
    reason,
    map: {
      id: map.id,
      title: map.title,
      color: normalizeMapColor(map.color, defaultMapColor(map.id)),
      nodes: map.nodes,
      edges: map.edges,
      updatedAt: map.updatedAt ?? null,
      updatedBy: map.updatedBy ?? null,
      createdAt: map.createdAt ?? map.updatedAt ?? null,
      createdBy: map.createdBy ?? map.updatedBy ?? null,
      version: map.version ?? 1,
    },
  }
  const temporaryFile = `${backupFile}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(temporaryFile, `${JSON.stringify(backup, null, 2)}\n`, 'utf8')
  await replaceFileWithRetry(temporaryFile, backupFile)
  return backup
}

function dailyBackupSummary(backup) {
  return {
    snapshotSha256: digest(normalizeMapForPersistence(backup.map)),
    date: backup.date,
    mapId: backup.mapId,
    title: backup.map.title,
    color: backup.map.color,
    nodeCount: backup.map.nodes.length,
    backedUpAt: backup.backedUpAt,
    backedUpBy: backup.backedUpBy,
    reason: backup.reason,
    mapUpdatedAt: backup.map.updatedAt,
    mapUpdatedBy: backup.map.updatedBy,
  }
}

async function listDailyBackups(mapId) {
  const directory = dailyBackupDirectoryForMap(mapId)
  try {
    const entries = await readdir(directory, { withFileTypes: true })
    const backups = await Promise.all(entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && isValidDailyBackupDate(entry.name.slice(0, -5)))
      .map(async (entry) => JSON.parse(await readFile(path.join(directory, entry.name), 'utf8'))))
    return backups
      .filter((backup) => backup?.mapId === mapId && isValidDailyBackupDate(backup.date) && isValidMap(backup.map))
      .sort((first, second) => String(second.date).localeCompare(String(first.date)))
      .map(dailyBackupSummary)
  } catch (error) {
    if (error?.code === 'ENOENT') return []
    throw error
  }
}

async function readDailyBackup(mapId, date) {
  if (!isValidDailyBackupDate(date)) return null
  try {
    const backup = JSON.parse(await readFile(dailyBackupFileForMap(mapId, date), 'utf8'))
    return backup?.mapId === mapId && backup.date === date && isValidMap(backup.map)
      ? { ...backup, map: normalizeMapForPersistence(backup.map) }
      : null
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function ensureDailyBackups() {
  const summaries = await listMaps()
  let created = 0
  for (const summary of summaries) {
    await withDocument(summary.id, async () => {
    const map = await readMap(summary.id)
    if (!map || map.trashedAt || map.archivedAt) return
    const backup = await writeDailyBackup(map, systemUser, 'scheduled', seoulDateString(), { overwrite: false })
    if (backup) created += 1
    })
  }
  return created
}

async function backfillDailyBackupsFromHistory() {
  const started = performance.now()
  const summaries = await listMaps()
  let created = 0
  let checkedMaps = 0
  let historyReadCount = 0
  let reusedHistoryCount = 0
  for (const summary of summaries) {
    const map = await readMap(summary.id)
    if (!map || map.trashedAt) continue
    const result = await backfillDailyBackupHistory({
      dataDirectory, map, isValidMapId, isValidRevisionId, isValidMap, dateString: seoulDateString,
      writeBackup: (snapshot, user, date) => writeDailyBackup(snapshot, user ?? systemUser, 'history-backfill', date, { overwrite: false }),
      writeIndex: writeStoredArray,
    })
    checkedMaps += 1
    created += result.created
    historyReadCount += result.historyReadCount
    reusedHistoryCount += result.reusedHistoryCount
  }
  console.log(`[일일 백업 이력 보정] 문서 ${checkedMaps}개, 이력 본문 읽기 ${historyReadCount}회, 인덱스 재사용 ${reusedHistoryCount}개, 백업 생성 ${created}개, ${Math.round(performance.now() - started)}ms`)
  return created
}

function revisionSummary(revision) {
  return {
    snapshotSha256: digest(normalizeMapForPersistence(revision.map)),
    id: revision.id,
    mapId: revision.mapId,
    title: revision.map.title,
    color: revision.map.color,
    nodeCount: revision.map.nodes.length,
    archivedAt: revision.archivedAt,
    archivedBy: revision.archivedBy,
    reason: revision.reason,
    mapUpdatedAt: revision.map.updatedAt,
    mapUpdatedBy: revision.map.updatedBy,
  }
}

// 이력 목록은 파일 이름(이력 ID의 저장 시각)으로 최신순 정렬하고 요청한 쪽의 이력만 읽는다.
// 예전에는 모든 이력을 읽어 정렬해 이력 1,197개 문서가 약 38초 걸렸다. offset은 정렬한 이력 파일 위치이며,
// 다른 문서의 이력·잘못된 형식·읽을 수 없는 파일은 건너뛰고 기록을 남긴다(그때만 한 쪽이 limit보다 짧다).
// snapshotSha256은 복원 시점의 정규화 규칙과 같아야 하므로 저장하지 않고 조회할 때 계산한다.
async function listMapRevisions(mapId, { offset = 0, limit = 50 } = {}) {
  const directory = revisionDirectoryForMap(mapId)
  try {
    const entries = await readdir(directory, { withFileTypes: true })
    const files = selectRevisionFiles(entries.filter((entry) => entry.isFile()).map((entry) => entry.name), isValidRevisionId)
    const preloaded = new Map()
    const candidates = []
    for (const file of files) {
      let time = revisionIdTime(file.id)
      if (time === null) {
        // 이력 ID 규칙 밖의 이름만 열어 archivedAt으로 자리를 정한다.
        const revision = await readRevisionFile(directory, file.name).catch(() => null)
        preloaded.set(file.name, revision)
        const archivedAt = Date.parse(revision?.archivedAt)
        time = Number.isFinite(archivedAt) ? archivedAt : 0
      }
      candidates.push({ ...file, time })
    }
    candidates.sort(compareRevisionsNewestFirst)
    const revisions = []
    let index = Math.max(0, offset)
    while (index < candidates.length && revisions.length < limit) {
      const candidate = candidates[index++]
      let revision = preloaded.get(candidate.name) ?? null
      if (!preloaded.has(candidate.name)) {
        try { revision = await readRevisionFile(directory, candidate.name) }
        catch (error) {
          if (error?.code !== 'ENOENT') console.warn('[History list skipped]', JSON.stringify({ mapId, file: candidate.name, reason: error?.message ?? 'read failed' }))
          continue
        }
      }
      if (revision?.mapId !== mapId || !isValidMap(revision.map)) {
        console.warn('[History list skipped]', JSON.stringify({ mapId, file: candidate.name, reason: 'not a revision of this document' }))
        continue
      }
      revisions.push(revisionSummary(revision))
    }
    const hasMore = index < candidates.length
    return { revisions, hasMore, nextOffset: hasMore ? index : null }
  } catch (error) {
    if (error?.code === 'ENOENT') return { revisions: [], hasMore: false, nextOffset: null }
    throw error
  }
}

async function readMapRevision(mapId, revisionId) {
  if (!isValidRevisionId(revisionId)) return null
  try {
    const directory = revisionDirectoryForMap(mapId)
    let revision
    try { revision = await readRevisionFile(directory, compressedRevisionFileName(revisionId)) }
    catch (error) { if (error?.code !== 'ENOENT') throw error; revision = await readRevisionFile(directory, rawRevisionFileName(revisionId)) }
    return revision?.mapId === mapId && isValidMap(revision.map)
      ? { ...revision, map: normalizeMapForPersistence(revision.map) }
      : null
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function saveMap(mapId, map, user, title, color, revisionReason = 'edit', {
  sharedKnowledgeReviewRequests = new Map(),
  expectedVersion = null,
  validatePayload = null,
  reconstructionCreate = false,
} = {}) {
  storageResources.assert(`doc:${mapId}`)
  if (!storageChanges.current()) return storageChanges.run(() => saveMap(mapId, map, user, title, color, revisionReason,
    { sharedKnowledgeReviewRequests, expectedVersion, validatePayload, reconstructionCreate }))
  if (!reconstructionCreate) documentReconstruction?.assertWritable(mapId)
  await mkdir(dataDirectory, { recursive: true })
  const existing = await readMap(mapId)
  if (reconstructionCreate && (existing || !documentReconstruction?.metadata(mapId).reconstructionPending)) throw reconstructionError('전환 생성 대상이 올바르지 않습니다.', 409)
  if (Number.isInteger(expectedVersion) && existing?.version !== expectedVersion) {
    const error = new Error('다른 사용자가 먼저 문서를 변경했습니다.')
    error.code = 'VERSION_CONFLICT'
    error.currentVersion = existing?.version ?? null
    throw error
  }
  const now = new Date().toISOString()
  const normalizedMap = reconcileSharedKnowledgeReviews(
    existing,
    normalizeSharedKnowledgeMetadata(existing, normalizeMapForPersistence(map), user, now),
    {
      reviewRequests: sharedKnowledgeReviewRequests,
      reviewer: publicUser(user),
      reviewedAt: now,
    },
  )
  const payload = {
    nodes: normalizedMap.nodes,
    edges: normalizeMapEdges(normalizedMap).edges,
    id: mapId,
    title: normalizeTitle(title, existing?.title ?? '새 마인드맵'),
    color: normalizeMapColor(color, normalizeMapColor(existing?.color, defaultMapColor(mapId))),
    createdAt: existing?.createdAt ?? now,
    createdBy: existing?.createdBy ?? publicUser(user),
    updatedAt: now,
    updatedBy: publicUser(user),
    version: (existing?.version ?? 0) + 1,
  }
  if (validatePayload) validatePayload(payload)
  if (existing && mapContentSignature(existing) === mapContentSignature(payload)) return existing
  if (existing && !existing.trashedAt) {
    await archiveMapRevision(existing, user, revisionReason)
  }
  await writeStoredMap(mapId, payload, reconstructionCreate)
  storageChanges.effect('daily-backup', mapId, { map: payload, user, date: seoulDateString() })
  return payload
}

async function readOptionalFile(filePath) {
  try {
    return await readFile(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function restoreOptionalFile(filePath, content) {
  if (content === null) {
    await rm(filePath, { force: true })
    return
  }
  await mkdir(path.dirname(filePath), { recursive: true })
  const temporaryFile = `${filePath}.${randomBytes(5).toString('hex')}.tmp`
  await writeFile(temporaryFile, content)
  await replaceFileWithRetry(temporaryFile, filePath)
}

async function snapshotMapMoveFiles(mapIds, additionalFiles = []) {
  const paths = new Set(additionalFiles)
  const revisionFiles = new Map()
  for (const mapId of mapIds) {
    paths.add(mapFileForId(mapId))
    paths.add(commentFileForMap(mapId))
    paths.add(dailyBackupFileForMap(mapId, seoulDateString()))
    const directory = revisionDirectoryForMap(mapId)
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (error?.code === 'ENOENT') return []
      throw error
    })
    revisionFiles.set(mapId, new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name)))
  }
  const files = new Map()
  for (const filePath of paths) files.set(filePath, await readOptionalFile(filePath))
  return { files, revisionFiles }
}

async function restoreMapMoveFiles(snapshot) {
  for (const [filePath, content] of snapshot.files) await restoreOptionalFile(filePath, content)
  for (const [mapId, previousNames] of snapshot.revisionFiles) {
    const directory = revisionDirectoryForMap(mapId)
    const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
      if (error?.code === 'ENOENT') return []
      throw error
    })
    await Promise.all(entries
      .filter((entry) => entry.isFile() && !previousNames.has(entry.name))
      .map((entry) => rm(path.join(directory, entry.name), { force: true })))
  }
}

function cardMoveTouchesDelegation(delegation, sourceMapId, movedCardIds) {
  const targetSide = delegation.mapId === sourceMapId && movedCardIds.has(delegation.targetCardId)
  const parentSide = (delegation.parentMapId ?? delegation.mapId) === sourceMapId
    && movedCardIds.has(delegation.parentCardId)
  return { targetSide, parentSide, touched: targetSide || parentSide }
}

function cardMoveTouchesGroupInstruction(instruction, sourceMapId, movedCardIds) {
  const targetSide = instruction.targetMapId === sourceMapId && movedCardIds.has(instruction.targetCardId)
  const parentSide = instruction.parentMapId === sourceMapId && movedCardIds.has(instruction.parentCardId)
  return { targetSide, parentSide, touched: targetSide || parentSide }
}

async function prepareMovedImageAssets(sourceMapId, targetMapId, targetMap, movedCardIds) {
  const assetIdChanges = new Map()
  const assetCopies = []
  for (const node of targetMap.nodes) {
    const sourceAssetId = movedCardIds.has(node.id) && node.data?.kind === 'image'
      ? node.data?.image?.assetId
      : null
    if (!sourceAssetId || assetIdChanges.has(sourceAssetId)) continue
    let content
    try {
      content = await readFile(imageAssetFile(sourceMapId, sourceAssetId))
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      throw new CrossDocumentCardMoveError('이동할 이미지 카드의 원본 자산을 찾을 수 없습니다.', 409, 'CARD_MOVE_IMAGE_ASSET_MISSING', {
        cardId: node.id,
        assetId: sourceAssetId,
      })
    }
    let targetAssetId = sourceAssetId
    const existing = await readOptionalFile(imageAssetFile(targetMapId, targetAssetId))
    if (existing && !existing.equals(content)) {
      const extension = sourceAssetId.slice(sourceAssetId.lastIndexOf('.'))
      targetAssetId = `${randomBytes(16).toString('hex')}${extension}`
    }
    assetIdChanges.set(sourceAssetId, targetAssetId)
    if (!existing || targetAssetId !== sourceAssetId) {
      assetCopies.push({ targetAssetId, content, filePath: imageAssetFile(targetMapId, targetAssetId) })
    }
  }
  if (assetIdChanges.size === 0) return { targetMap, assetCopies }
  return {
    targetMap: {
      ...targetMap,
      nodes: targetMap.nodes.map((node) => {
        const sourceAssetId = movedCardIds.has(node.id) && node.data?.kind === 'image'
          ? node.data?.image?.assetId
          : null
        const targetAssetId = sourceAssetId ? assetIdChanges.get(sourceAssetId) : null
        return targetAssetId && targetAssetId !== sourceAssetId
          ? { ...node, data: { ...node.data, image: { ...node.data.image, assetId: targetAssetId } } }
          : node
      }),
    },
    assetCopies,
  }
}

async function moveCardAcrossDocuments({
  sourceMapId,
  cardId,
  cardIds,
  targetMapId,
  targetParentCardId,
  targetPosition,
  sourceVersion,
  targetVersion,
  user,
}) {
  const [sourceMap, targetMap] = await Promise.all([readMap(sourceMapId), readMap(targetMapId)])
  if (!sourceMap || sourceMap.trashedAt || sourceMap.archivedAt) {
    throw new CrossDocumentCardMoveError('활성 원본 문서를 찾을 수 없습니다.', 404, 'CARD_MOVE_SOURCE_NOT_FOUND')
  }
  if (!targetMap || targetMap.trashedAt || targetMap.archivedAt) {
    throw new CrossDocumentCardMoveError('활성 대상 문서를 찾을 수 없습니다.', 404, 'CARD_MOVE_TARGET_NOT_FOUND')
  }
  documentReconstruction.assertWritable(sourceMapId)
  documentReconstruction.assertWritable(targetMapId)
  if (!Number.isInteger(sourceVersion) || !Number.isInteger(targetVersion)) {
    throw new CrossDocumentCardMoveError('원본과 대상 문서의 최신 버전이 필요합니다.', 400, 'CARD_MOVE_VERSION_REQUIRED')
  }
  if (sourceMap.version !== sourceVersion || targetMap.version !== targetVersion) {
    throw new CrossDocumentCardMoveError('원본 또는 대상 문서가 변경되었습니다. 두 문서를 다시 조회하세요.', 409, 'VERSION_CONFLICT', {
      sourceVersion: sourceMap.version,
      targetVersion: targetMap.version,
    })
  }

  const plan = planCrossDocumentCardMove({ sourceMap, targetMap, cardId, cardIds, targetParentCardId, targetPosition })
  const movedCardIds = plan.movedCardIds
  const orderedMovedCardIds = sourceMap.nodes.filter((node) => movedCardIds.has(node.id)).map((node) => node.id)
  const activeDelegations = [...aiDelegations.values()].filter((delegation) => {
    const relation = cardMoveTouchesDelegation(delegation, sourceMapId, movedCardIds)
    return relation.touched && !aiDelegationIsTerminal(delegation)
  })
  if (activeDelegations.length > 0) {
    throw new CrossDocumentCardMoveError('이동 대상 카드에 완료되지 않은 AI 위임이 있습니다.', 409, 'CARD_MOVE_ACTIVE_DELEGATION', {
      delegationIds: activeDelegations.map((delegation) => delegation.id),
      cardIds: [...new Set(activeDelegations.flatMap((delegation) => [delegation.parentCardId, delegation.targetCardId]).filter((id) => movedCardIds.has(id)))],
    })
  }
  const activeInstructions = [...groupDocumentInstructions.values()].filter((instruction) => {
    const relation = cardMoveTouchesGroupInstruction(instruction, sourceMapId, movedCardIds)
    return relation.touched && ['queued', 'delivered'].includes(instruction.state)
  })
  if (activeInstructions.length > 0) {
    throw new CrossDocumentCardMoveError('이동 대상 카드에 전달 중인 그룹 문서 지시가 있습니다.', 409, 'CARD_MOVE_ACTIVE_GROUP_INSTRUCTION', {
      instructionIds: activeInstructions.map((instruction) => instruction.id),
    })
  }
  const workStates = await aiConversationWorkStates(sourceMapId, [...movedCardIds])
  if (workStates?.activeCardIds?.length > 0) {
    throw new CrossDocumentCardMoveError('이동 대상 카드의 AI 대화가 현재 작업 중입니다.', 409, 'CARD_MOVE_ACTIVE_AI_CONVERSATION', {
      cardIds: workStates.activeCardIds,
    })
  }

  const pendingConversationCardIds = new Set([
    ...[...cardConversationStartRecords.values()].filter((record) => record.mapId === sourceMapId
      && movedCardIds.has(record.cardId) && !['ready', 'failed', 'closed'].includes(record.state)).map((record) => record.cardId),
    ...[...aiConversationLaunches.values()].filter((launch) => {
      if (launch.mapId !== sourceMapId || !movedCardIds.has(launch.cardId) || launch.expiresAt <= Date.now()) return false
      const conversationId = aiAttributions.get(launch.attributionKey)?.conversationId
      const card = sourceMap.nodes.find((node) => node.id === launch.cardId)
      return !conversationId || !isAiConversationLinked(card?.data, conversationId)
    }).map((launch) => launch.cardId),
  ])
  if (pendingConversationCardIds.size) throw new CrossDocumentCardMoveError('이동 대상 카드에서 AI 대화를 생성하거나 인계하고 있습니다. 완료한 뒤 다시 시도하세요.',
    409, 'CARD_MOVE_PENDING_AI_CONVERSATION', { cardIds: [...pendingConversationCardIds] })

  if (sourceMapId === targetMapId) {
    if (!isValidMap(plan.targetMap)) throw new CrossDocumentCardMoveError('이동 결과 문서 형식이 올바르지 않습니다.', 409, 'CARD_MOVE_INVALID_RESULT')
    const saved = await saveMap(sourceMapId, plan.targetMap, user, sourceMap.title, sourceMap.color, 'card-move', { expectedVersion: sourceMap.version })
    const operation = {
      id: `card-move-${Date.now().toString(36)}-${randomBytes(5).toString('hex')}`, state: 'applied',
      sourceMapId, targetMapId, movedRootCardId: plan.rootCardIds[0], movedRootCardIds: plan.rootCardIds,
      movedCardIds: orderedMovedCardIds, previousParentCardId: plan.previousParentCardId,
      previousParents: plan.previousParents, targetParentCardId,
      sourceVersionBefore: sourceMap.version, sourceVersionAfter: saved.version,
      targetVersionBefore: targetMap.version, targetVersionAfter: saved.version,
      movedCommentCount: 0, updatedReferenceCount: 0, updatedReferenceMapIds: [],
      updatedConversationCount: 0, updatedAttributionCount: 0, updatedDelegationCount: 0,
      updatedGroupInstructionCount: 0, updatedNotificationCount: 0,
      movedAt: new Date().toISOString(), movedBy: publicUser(user),
    }
    await writeStoredArray(cardMoveOperationsFile, [operation, ...await readStoredArray(cardMoveOperationsFile)].slice(0, 500))
    return { operation, sourceMap: saved, targetMap: saved }
  }

  const preparedImages = await prepareMovedImageAssets(
    sourceMapId,
    targetMapId,
    plan.targetMap,
    movedCardIds,
  )
  const mapCandidates = new Map([
    [sourceMapId, plan.sourceMap],
    [targetMapId, preparedImages.targetMap],
  ])
  const summaries = await listMaps({ includeArchived: true, includeTrashed: true, includePending: true })
  for (const summary of summaries) {
    if (mapCandidates.has(summary.id)) continue
    const map = await readMap(summary.id)
    if (map) mapCandidates.set(summary.id, map)
  }
  let updatedReferenceCount = 0
  const referenceMapIds = new Set()
  const changedMaps = new Map()
  for (const [mapId, map] of mapCandidates) {
    const rewritten = rewriteMovedCardReferences(map, sourceMapId, targetMapId, movedCardIds)
    updatedReferenceCount += rewritten.updatedReferenceCount
    if (rewritten.updatedReferenceCount > 0) referenceMapIds.add(mapId)
    if (mapId === sourceMapId || mapId === targetMapId || rewritten.updatedReferenceCount > 0) {
      if (map.trashedAt) throw new CrossDocumentCardMoveError(`휴지통의 “${map.title}” 문서가 이동할 카드를 참조하고 있습니다. 해당 문서를 복원하거나 영구 삭제한 뒤 이동하세요.`,
        409, 'CARD_MOVE_REFERENCE_DOCUMENT_UNAVAILABLE', { mapId })
      try { documentReconstruction.assertWritable(mapId) }
      catch (error) {
        if (error.code !== 'DOCUMENT_ARCHIVED') throw error
        throw new CrossDocumentCardMoveError(`“${map.title}” 문서의 Ref를 갱신할 수 없습니다. 보관 문서를 복원하거나 문서 전환을 완료한 뒤 이동하세요.`,
          409, 'CARD_MOVE_REFERENCE_DOCUMENT_UNAVAILABLE', { mapId })
      }
      if (!isValidMap(rewritten.map)) {
        throw new CrossDocumentCardMoveError('이동 결과 문서 형식이 올바르지 않습니다.', 409, 'CARD_MOVE_INVALID_RESULT', { mapId })
      }
      changedMaps.set(mapId, rewritten.map)
    }
  }

  const [sourceComments, targetComments] = await Promise.all([
    readStoredArray(commentFileForMap(sourceMapId)),
    readStoredArray(commentFileForMap(targetMapId)),
  ])
  const movedComments = sourceComments.filter((comment) => movedCardIds.has(comment.nodeId))
  const targetCommentIds = new Set(targetComments.map((comment) => comment.id))
  const collidingCommentIds = movedComments.filter((comment) => targetCommentIds.has(comment.id)).map((comment) => comment.id)
  if (collidingCommentIds.length > 0) {
    throw new CrossDocumentCardMoveError('대상 문서에 같은 ID의 댓글이 있어 이동할 수 없습니다.', 409, 'CARD_MOVE_COMMENT_ID_COLLISION', {
      commentIds: collidingCommentIds,
    })
  }
  const nextSourceComments = sourceComments.filter((comment) => !movedCardIds.has(comment.nodeId))
  const nextTargetComments = [...targetComments, ...movedComments.map((comment) => ({ ...comment, mapId: targetMapId }))]

  const notificationUpdates = []
  const notificationEntries = await readdir(notificationsDirectory, { withFileTypes: true }).catch((error) => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  let updatedNotificationCount = 0
  for (const entry of notificationEntries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const filePath = path.join(notificationsDirectory, entry.name)
    const notifications = await readStoredArray(filePath)
    let count = 0
    const next = notifications.map((notification) => {
      if (notification.mapId !== sourceMapId || !movedCardIds.has(notification.nodeId)) return notification
      count += 1
      return { ...notification, mapId: targetMapId, mapTitle: targetMap.title }
    })
    if (count > 0) {
      updatedNotificationCount += count
      notificationUpdates.push({ filePath, next })
    }
  }

  const affectedAttributions = [...aiAttributions.entries()]
    .filter(([, attribution]) => attribution.mapId === sourceMapId && movedCardIds.has(attribution.cardId))
  const affectedConversationAttributions = [...aiConversationAttributions.entries()]
    .filter(([, attribution]) => attribution.mapId === sourceMapId && movedCardIds.has(attribution.cardId))
  for (const [, attribution] of affectedConversationAttributions) {
    const targetKey = conversationAttributionKey(targetMapId, attribution.cardId)
    const existing = aiConversationAttributions.get(targetKey)
    if (existing) {
      throw new CrossDocumentCardMoveError('대상 문서에 충돌하는 AI 대화 귀속 정보가 있습니다.', 409, 'CARD_MOVE_AI_ATTRIBUTION_COLLISION', {
        cardId: attribution.cardId,
      })
    }
  }
  const affectedOrigins = [...aiConversationOrigins.entries()]
    .filter(([, origin]) => origin.mapId === sourceMapId && movedCardIds.has(origin.cardId))
  const affectedDelegations = [...aiDelegations.entries()]
    .filter(([, delegation]) => cardMoveTouchesDelegation(delegation, sourceMapId, movedCardIds).touched)
  const affectedInstructions = [...groupDocumentInstructions.entries()]
    .filter(([, instruction]) => cardMoveTouchesGroupInstruction(instruction, sourceMapId, movedCardIds).touched)

  const changedMapIds = [...changedMaps.keys()]
  const stateFiles = [
    ...notificationUpdates.map((item) => item.filePath),
    aiAttributionsFile,
    aiConversationAttributionsFile,
    aiConversationOriginsFile,
    aiDelegationsFile,
    groupDocumentInstructionsFile,
    cardMoveOperationsFile,
  ]
  const fileSnapshot = await snapshotMapMoveFiles(changedMapIds, stateFiles)
  const createdAssetFiles = []
  const operationId = `card-move-${Date.now().toString(36)}-${randomBytes(5).toString('hex')}`
  const savedMaps = new Map()
  storageChanges.onRollback(() => {
    for (const [key, attribution] of affectedAttributions) aiAttributions.set(key, attribution)
    for (const [key, attribution] of affectedConversationAttributions) {
      aiConversationAttributions.delete(conversationAttributionKey(targetMapId, attribution.cardId))
      aiConversationAttributions.set(key, attribution)
    }
    for (const [id, origin] of affectedOrigins) aiConversationOrigins.set(id, origin)
    for (const [id, delegation] of affectedDelegations) aiDelegations.set(id, delegation)
    for (const [id, instruction] of affectedInstructions) groupDocumentInstructions.set(id, instruction)
  })
  try {
    for (const asset of preparedImages.assetCopies) {
      await mkdir(path.dirname(asset.filePath), { recursive: true })
      await writeFile(asset.filePath, asset.content, { flag: 'wx', mode: 0o600 })
      createdAssetFiles.push(asset.filePath)
    }
    const saveOrder = [targetMapId, sourceMapId, ...changedMapIds.filter((mapId) => ![sourceMapId, targetMapId].includes(mapId))]
    for (const mapId of saveOrder) {
      const current = mapId === sourceMapId ? sourceMap : mapId === targetMapId ? targetMap : mapCandidates.get(mapId)
      const candidate = changedMaps.get(mapId)
      const saved = await saveMap(mapId, candidate, user, current.title, current.color, 'cross-document-card-move', {
        expectedVersion: current.version,
      })
      savedMaps.set(mapId, saved)
    }
    if (movedComments.length > 0) {
      await writeStoredArray(commentFileForMap(sourceMapId), nextSourceComments)
      await writeStoredArray(commentFileForMap(targetMapId), nextTargetComments)
    }
    for (const update of notificationUpdates) await writeStoredArray(update.filePath, update.next)

    for (const [key, attribution] of affectedAttributions) {
      aiAttributions.set(key, { ...attribution, mapId: targetMapId })
    }
    for (const [sourceKey, attribution] of affectedConversationAttributions) {
      aiConversationAttributions.delete(sourceKey)
      aiConversationAttributions.set(conversationAttributionKey(targetMapId, attribution.cardId), {
        ...attribution,
        mapId: targetMapId,
      })
    }
    for (const [conversationId, origin] of affectedOrigins) {
      aiConversationOrigins.set(conversationId, { ...origin, mapId: targetMapId })
    }
    for (const [delegationId, delegation] of affectedDelegations) {
      const relation = cardMoveTouchesDelegation(delegation, sourceMapId, movedCardIds)
      const previousParentMapId = delegation.parentMapId ?? delegation.mapId
      aiDelegations.set(delegationId, {
        ...delegation,
        ...(relation.targetSide ? { mapId: targetMapId } : {}),
        parentMapId: relation.parentSide ? targetMapId : previousParentMapId,
      })
    }
    for (const [instructionId, instruction] of affectedInstructions) {
      const relation = cardMoveTouchesGroupInstruction(instruction, sourceMapId, movedCardIds)
      groupDocumentInstructions.set(instructionId, {
        ...instruction,
        ...(relation.targetSide ? { targetMapId } : {}),
        ...(relation.parentSide ? { parentMapId: targetMapId } : {}),
      })
    }
    const persistenceResults = await Promise.allSettled([
      persistAiAttributions(),
      persistAiConversationAttributions(),
      persistAiConversationOrigins(),
      persistAiDelegations(),
      persistGroupDocumentInstructions(),
    ])
    const persistenceFailure = persistenceResults.find((result) => result.status === 'rejected')
    if (persistenceFailure) throw persistenceFailure.reason

    const sourceSaved = savedMaps.get(sourceMapId)
    const targetSaved = savedMaps.get(targetMapId)
    const operation = {
      id: operationId,
      state: 'applied',
      sourceMapId,
      targetMapId,
      movedRootCardId: plan.rootCardIds[0],
      movedRootCardIds: plan.rootCardIds,
      movedCardIds: orderedMovedCardIds,
      previousParentCardId: plan.previousParentCardId,
      previousParents: plan.previousParents,
      targetParentCardId,
      sourceVersionBefore: sourceMap.version,
      sourceVersionAfter: sourceSaved.version,
      targetVersionBefore: targetMap.version,
      targetVersionAfter: targetSaved.version,
      movedCommentCount: movedComments.length,
      updatedReferenceCount,
      updatedReferenceMapIds: [...referenceMapIds],
      updatedConversationCount: new Set([
        ...affectedOrigins.map(([conversationId]) => conversationId),
        ...affectedConversationAttributions.map(([, attribution]) => attribution.conversationId),
      ]).size,
      updatedAttributionCount: affectedAttributions.length + affectedConversationAttributions.length,
      updatedDelegationCount: affectedDelegations.length,
      updatedGroupInstructionCount: affectedInstructions.length,
      updatedNotificationCount,
      movedAt: new Date().toISOString(),
      movedBy: publicUser(user),
    }
    const operations = await readStoredArray(cardMoveOperationsFile)
    await writeStoredArray(cardMoveOperationsFile, [operation, ...operations].slice(0, 500))
    clearAiConversationRuntimeMap(sourceMapId)
    clearAiConversationRuntimeMap(targetMapId)
    return { operation, sourceMap: sourceSaved, targetMap: targetSaved }
  } catch (error) {
    for (const [key, attribution] of affectedAttributions) aiAttributions.set(key, attribution)
    for (const [sourceKey, attribution] of affectedConversationAttributions) {
      aiConversationAttributions.delete(conversationAttributionKey(targetMapId, attribution.cardId))
      aiConversationAttributions.set(sourceKey, attribution)
    }
    for (const [conversationId, origin] of affectedOrigins) aiConversationOrigins.set(conversationId, origin)
    for (const [delegationId, delegation] of affectedDelegations) aiDelegations.set(delegationId, delegation)
    for (const [instructionId, instruction] of affectedInstructions) groupDocumentInstructions.set(instructionId, instruction)
    let rollbackError = null
    try {
      await restoreMapMoveFiles(fileSnapshot)
    } catch (restoreError) {
      rollbackError = restoreError
    } finally {
      await Promise.allSettled(createdAssetFiles.map((filePath) => rm(filePath, { force: true })))
    }
    if (rollbackError) throw new AggregateError([error, rollbackError], '문서 간 카드 이동 실패 후 원본 복구에도 실패했습니다.')
    throw error
  }
}

function sendCardMoveResponse(response, status, body) {
  return sendJson(response, status, body)
}

async function trashMap(mapId, user) {
  const map = await readMap(mapId)
  if (!map || map.trashedAt) return null
  const payload = {
    ...map,
    trashedAt: new Date().toISOString(),
    trashedBy: publicUser(user),
    lifecycleVersion: await documentReconstruction.advanceLifecycle(mapId, map.lifecycleVersion),
  }
  await writeStoredMap(mapId, payload)
  return payload
}

async function restoreMap(mapId, user) {
  const map = await readMap(mapId)
  if (!map?.trashedAt) return null
  if (map.archivedAt && documentReconstruction.metadata(mapId).trashedAt) {
    const restored = await documentReconstruction.setArchivedTrash(mapId, {
      baseVersion: map.version, baseLifecycleVersion: map.lifecycleVersion ?? 0, trashed: false,
    }, publicUser(user))
    deletedAiDocumentIds.delete(mapId)
    return restored
  }
  const payload = {
    ...map,
    updatedAt: new Date().toISOString(),
    updatedBy: publicUser(user),
    lifecycleVersion: await documentReconstruction.advanceLifecycle(mapId, map.lifecycleVersion),
  }
  delete payload.trashedAt
  delete payload.trashedBy
  await writeStoredMap(mapId, payload)
  deletedAiDocumentIds.delete(mapId)
  return payload
}

async function permanentlyDeleteTrashedMaps(mapIds) {
  const uniqueMapIds = [...new Set(mapIds)]
  const maps = await Promise.all(uniqueMapIds.map((mapId) => readMap(mapId)))
  if (maps.some((map) => !map?.trashedAt)) return null
  if (uniqueMapIds.some((id) => cardConversationStarts.isActive(id))) {
    throw reconstructionError('AI 대화 인계 처리 중인 문서는 영구 삭제할 수 없습니다. 처리가 끝난 뒤 다시 시도하세요.', 409, 'TRASH_AI_WORK_BUSY')
  }

  if (aiDocumentDeletionBusy(uniqueMapIds, {
    delegations: aiDelegations.values(), instructions: groupDocumentInstructions.values(),
    leases: [...Object.values(localWorkspacePoolManager.state?.leases ?? {}), ...Object.values(remoteWorkspacePool.state?.leases ?? {})],
    delegationBusy: (id) => aiDelegationActions.has(id) || integrationRecoveryQueue.running.has(id),
    instructionBusy: (id) => groupDocumentInstructionActions.has(id),
  })) throw reconstructionError('AI 실행 또는 작업공간 처리가 진행 중인 문서는 영구 삭제할 수 없습니다. 작업을 종료한 뒤 다시 시도하세요.', 409, 'TRASH_AI_WORK_BUSY')

  const deletedMapIds = new Set(uniqueMapIds)
  const recordMaps = [aiAttributions, aiConversationAttributions, aiConversationOrigins, aiDelegations,
    aiRequestReceipts, groupDocumentInstructions, aiConversationLaunches, cardConversationStartRecords]
  const beforeRecords = recordMaps.map((records) => [...records.entries()])
  const beforeDeletedIds = [...deletedAiDocumentIds]
  storageChanges.onRollback(() => {
    deletedAiDocumentIds.clear(); for (const id of beforeDeletedIds) deletedAiDocumentIds.add(id)
    recordMaps.forEach((records, i) => { records.clear(); for (const [id, record] of beforeRecords[i]) records.set(id, record) })
  })
  const removedDelegationIds = [...aiDelegations.values()].filter((record) => aiRecordReferencesMaps(record, deletedMapIds)).map((record) => record.id)
  for (const [key, launch] of aiConversationLaunches) {
    if (aiRecordReferencesMaps(launch, deletedMapIds)) aiLaunchTracking.remove(key)
  }
  removeAiDocumentRecords(uniqueMapIds, deletedAiDocumentIds, [
    aiAttributions, aiConversationAttributions, aiConversationOrigins, aiDelegations, aiRequestReceipts, groupDocumentInstructions, aiConversationLaunches, cardConversationStartRecords,
  ])
  for (const id of removedDelegationIds) aiDelegationWaitPolls.delete(id)
  for (const id of uniqueMapIds) clearAiConversationRuntimeMap(id)
  // 실패하면 문서를 휴지통에 남겨 재시도할 수 있게 한다. 재시도도 모든 저장소를 다시 기록한다.
  const cleanupResults = await Promise.allSettled([
    persistAiAttributions(), persistAiConversationAttributions(), persistAiConversationOrigins(),
    persistAiDelegations(), persistGroupDocumentInstructions(), persistCardConversationStarts(), aiDelegationRequestFailures.purgeMaps(uniqueMapIds),
    writeStoredArray(aiRequestReceiptsFile, [...aiRequestReceipts.values()]),
  ])
  if (cleanupResults.some((result) => result.status === 'rejected')) {
    throw reconstructionError('AI 기록 정리가 일부 실패했습니다. 문서는 휴지통에 남아 있습니다. 저장소 상태를 확인한 뒤 영구 삭제를 다시 시도하세요.', 500, 'TRASH_AI_RECORD_CLEANUP_FAILED')
  }

  await Promise.all(uniqueMapIds.flatMap((mapId) => [
    rm(mapFileForId(mapId), { force: true }),
    rm(commentFileForMap(mapId), { force: true }),
    rm(revisionDirectoryForMap(mapId), { recursive: true, force: true }),
    rm(dailyBackupDirectoryForMap(mapId), { recursive: true, force: true }),
    rm(imageAssetsDirectoryForMap(mapId), { recursive: true, force: true }),
  ]))

  const notificationEntries = await readdir(notificationsDirectory, { withFileTypes: true }).catch((error) => {
    if (error?.code === 'ENOENT') return []
    throw error
  })
  await Promise.all(notificationEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map(async (entry) => {
      const filePath = path.join(notificationsDirectory, entry.name)
      const notifications = await readStoredArray(filePath).catch(() => null)
      if (!notifications) return
      const remaining = notifications.filter((notification) => !deletedMapIds.has(notification.mapId))
      if (remaining.length !== notifications.length) await writeStoredArray(filePath, remaining)
    }))

  const remainingMaps = await listMaps()
  await reconcileDocumentLayout(remainingMaps.map((map) => map.id))
  return uniqueMapIds
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

async function serveStatic(request, response, pathname) {
  let requestedPath = pathname === '/' ? '/index.html' : pathname
  let filePath = path.resolve(distDirectory, `.${requestedPath}`)
  if (!filePath.startsWith(distDirectory)) return false

  try {
    const fileStat = await stat(filePath)
    if (!fileStat.isFile()) return false
  } catch {
    if (!path.extname(requestedPath)) filePath = path.join(distDirectory, 'index.html')
    else return false
  }

  try {
    const content = await readFile(filePath)
    response.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filePath)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    })
    response.end(content)
    return true
  } catch {
    return false
  }
}

storageChanges.registerEffect('notification', {
  keys: ({ user }) => [`notification:${user.id}`],
  run: ({ user, payload }) => createNotification(user, payload),
})
storageChanges.registerEffect('daily-backup', {
  keys: ({ map }) => [`doc:${map.id}`],
  run: ({ map, user, date }) => writeDailyBackup(map, user, 'automatic', date),
})
storageChanges.registerEffect('sse', {
  keys: () => [],
  run: ({ payload }, eventId) => broadcastEvent({ ...payload, eventId }, (client) => {
    const userId = payload.notification?.userId ?? payload.userId
    return !userId || client.user.id === userId
  }),
})
startupTiming.mark('moduleSetup')
// 정본 복구는 모든 migration, 메모리 로드, scheduler, listen보다 먼저 수행한다.
await storageJournal.recover()
startupTiming.mark('storageJournalRecover')
integrationToken = await loadIntegrationToken()
const adminBootstrapped = await loadUsers()
await loadSessions()
startupTiming.mark('loadUsersSessions')
await loadAiAttributions()
await loadAiConversationAttributions()
startupTiming.mark('loadAiAttributions')
await loadMachineRegistry()
await loadAiConversationOrigins()
startupTiming.mark('loadMachinesOrigins')
await loadAiDelegations()
startupTiming.mark('loadAiDelegations')
aiDelegationRequestFailures = await createAiDelegationRequestFailures({
  withMutation: (action) => withResources(['state:_ai-delegation-request-failures.json'], action), onRollback: storageChanges.onRollback,
  filePath: path.join(dataDirectory, '_ai-delegation-request-failures.json'), readJson: readStoredArray, writeJson: writeStoredArray,
  deletedMapIds: deletedAiDocumentIds,
})
await loadGroupDocumentInstructions()
startupTiming.mark('loadGroupInstructions')
for (const record of await readStoredArray(cardConversationStartsFile)) {
  if (/^ccs[:-][a-f0-9]{64}$/.test(record?.id ?? '') && isValidMapId(record.mapId)
    && typeof record.cardId === 'string' && typeof record.input?.initialMessage === 'string') {
    cardConversationStartRecords.set(record.id, record)
  }
}
await loadAiWorkspaceHistories()
await loadDistributedWorkSettings()
startupTiming.mark('loadWorkspaceHistoriesSettings')
documentReconstruction = await createDocumentReconstruction({
  withMutation: (action) => { storageResources.assert('catalog'); return action() },
  onRollback: storageChanges.onRollback,
  projectReferenceData: projectReferenceNodeData,
  proposalBaseline: (plan) => reconstructionRequests.validationBaseline(plan),
  dataDirectory, writeJson: writeStoredArray, readMap, listMaps, readLayout: readDocumentLayout, isValidMap,
  readComments: (mapId) => readStoredArray(commentFileForMap(mapId)),
  saveMap: (...args) => saveMap(...args, { reconstructionCreate: true }),
  checkIdle: async (mapIds) => {
    for (const mapId of mapIds) {
      const delegation = [...aiDelegations.values()].find((item) => [item.mapId, item.parentMapId].includes(mapId) && !aiDelegationIsTerminal(item))
      if (delegation) {
        const targetSide = delegation.mapId === mapId
        throw reconstructionError(
          `미종료 AI 위임이 있습니다: ${delegation.id} (${delegation.state})`,
          409,
          'RECONSTRUCTION_AI_BUSY',
          { delegation: {
            id: delegation.id,
            state: delegation.state,
            mapId,
            cardId: targetSide ? delegation.targetCardId : delegation.parentCardId,
            cardLabel: targetSide ? delegation.targetCardLabel : delegation.parentCardLabel,
          } },
        )
      }
      const map = await readMap(mapId)
      if (!map) throw reconstructionError('원본 문서를 찾을 수 없습니다.', 404)
      const links = map.nodes.flatMap((node) => aiConversationLinksFromData(node.data))
      const machines = [...new Set(links.map((link) => conversationHomeMachineId(link.conversationId, link)))]
      const snapshots = new Map(await Promise.all(machines.map(async (id) => [id, await fetchAiConversationRuntimeSnapshot(id, true)])))
      if (links.some((link) => {
        const snapshot = snapshots.get(conversationHomeMachineId(link.conversationId, link))
        return !snapshot?.available || (snapshot.runtimes.get(link.conversationId)?.state ?? 'idle') !== 'idle'
      })) throw reconstructionError('AI가 실행 중이거나 상태를 확인하지 못했습니다. 작업 상태를 확인한 뒤 다시 시도하세요.', 409, 'RECONSTRUCTION_AI_BUSY')
    }
  },
  checkGroup: async (mapIds, { operation } = {}) => {
    const layout = await readDocumentLayout((await listMaps()).map((map) => map.id))
    const memberships = new Set(mapIds.map((id) => layout.groups.find((group) => group.mapIds.includes(id))?.id ?? null))
    if (memberships.size > 1) throw reconstructionError('한 번의 전환에는 같은 그룹의 문서만 포함하세요. 그룹 밖 문서는 그룹 밖 문서끼리 정리할 수 있습니다.', 409)
    for (const group of layout.groups.filter((group) => group.mapIds.some((id) => mapIds.includes(id)))) {
      const project = await groupProjects.read(group.id)
      if (!mapIds.includes(project.coordinatorMapId)) continue
      if (operation !== 'archive' || mapIds.length !== 1) {
        throw reconstructionError('그룹 총괄 문서는 현재 기준과 승인 범위의 기준점으로 유지하세요. 이번 전환에는 하위 문서만 포함할 수 있습니다.', 409, 'RECONSTRUCTION_COORDINATOR')
      }
      assertCoordinatorArchiveAllowed({ group, coordinatorMapId: project.coordinatorMapId,
        delegations: aiDelegations.values(), documentInstructions: groupDocumentInstructions.values(),
        delegationInFlight: (id) => aiDelegationActions.has(id) || integrationRecoveryQueue.running.has(id),
        instructionInFlight: (id) => groupDocumentInstructionActions.has(id) })
    }
  },
  groupContext: async (mapIds) => {
    const layout = await readDocumentLayout((await listMaps()).map((map) => map.id))
    return Promise.all(layout.groups.filter((group) => group.mapIds.some((id) => mapIds.includes(id))).map(async (group) => ({
      groupId: group.id, name: group.name, mapIds: group.mapIds, project: await groupProjects.read(group.id),
    })))
  },
})
startupTiming.mark('documentReconstruction')
const reconstructionRequests = await createReconstructionRequests({ dataDirectory, writeJson: writeStoredArray, lifecycle: documentReconstruction, readMap,
  withMutation: (action) => withResources(['state:_document-reconstruction-requests.json'], action), onRollback: storageChanges.onRollback })
startupTiming.mark('reconstructionRequests')
const cardLayoutRequests = await createCardLayoutRequests({
  withMutation: (action) => withResources(['state:_card-layout-requests.json'], action), onRollback: storageChanges.onRollback,
  dataDirectory, writeJson: writeStoredArray, assertWritable: (id) => documentReconstruction.assertWritable(id),
  readSnapshot: async (id) => {
    if (!isValidMapId(id)) throw reconstructionError('문서 ID를 확인하세요.', 400)
    const map = await readMap(id)
    if (!map || map.trashedAt) throw reconstructionError('문서를 찾을 수 없습니다.', 404)
    const resolved = await resolveReferencesForMap(map)
    const stats = buildNodeCommentStats(await listComments(id))
    const renderMap = { ...resolved.map, nodes: resolved.map.nodes.map((node) => ({ ...node, data: { ...node.data,
      assignee: node.data.assigneeId ? users.filter((member) => member.id === node.data.assigneeId).map(publicUser)[0] : undefined,
      commentCount: (node.data.reference ? resolved.referenceCommentStats[node.id] : stats[node.id])?.total ?? 0,
      unresolvedCommentCount: (node.data.reference ? resolved.referenceCommentStats[node.id] : stats[node.id])?.unresolved ?? 0,
      referenceUnresolved: node.data.reference ? resolved.unresolvedReferenceNodeIds.includes(node.id) : undefined,
      imageAssetUrl: node.data.image ? `/api/maps/${encodeURIComponent(id)}/images/${encodeURIComponent(node.data.image.assetId)}` : undefined,
    } })) }
    return { map, renderMap }
  },
  savePositions: async (map, positions, actor) => {
    const updated = { ...map, nodes: map.nodes.map((node) => ({ ...node, position: positions.get(node.id) })) }
    return saveMap(map.id, updated, actor, undefined, undefined, 'card-layout', {
      expectedVersion: map.version,
      validatePayload: (payload) => {
        if (JSON.stringify(payload.nodes) !== JSON.stringify(updated.nodes) || JSON.stringify(payload.edges) !== JSON.stringify(map.edges)) throw reconstructionError('위치 이외의 데이터가 달라졌습니다. 배치 적용을 중단했습니다.', 409)
      },
    })
  },
})
startupTiming.mark('cardLayoutRequests')
let workspacePoolStartupRecoveryReady = false
try {
  const unconfirmedLeaseIds = [...aiDelegations.values()].filter((delegation) => delegation.state === 'recovery-required'
    && (!delegation.targetConversationId || delegation.failureReasonCode === 'AI_WORKSPACE_CONVERSATION_CONFLICT')
    && delegation.childOperationId && delegation.workspaceLease?.leaseId)
    .map((delegation) => delegation.workspaceLease.leaseId)
  if (await workspacePoolManager.initialize({ unconfirmedLeaseIds })) {
    startupTiming.mark('workspacePoolInitialize')
    console.log(`[Mind & Progress] AI 작업공간 pool registry를 불러왔습니다: ${workspacePoolRegistryFile}`)
    await reconcileAiDelegationWorkspaceLeases()
    workspacePoolStartupRecoveryReady = true
  }
} catch (error) {
  console.warn('[AI workspace pool startup]', error)
}
startupTiming.mark('workspacePoolReconcile')
await recoverAiConversationOrigins()
startupTiming.mark('recoverAiConversationOrigins')
const metadataMigration = await migrateStoredMapCreationMetadata()
if (metadataMigration.migratedDocuments > 0) {
  console.log(`[Mind & Progress] 문서 ${metadataMigration.migratedDocuments}개에 생성자와 생성 시각을 복원했습니다.`)
}
startupTiming.mark('migrateMapCreationMetadata')
const edgeMigration = await migrateStoredMapEdges()
if (edgeMigration.migratedDocuments > 0) {
  console.log(`[Mind & Progress] 베지어 화살표로 문서 ${edgeMigration.migratedDocuments}개, 연결선 ${edgeMigration.migratedEdges}개를 변환했습니다.`)
}
startupTiming.mark('migrateMapEdges')
const dailyBackupMigrationCount = await backfillDailyBackupsFromHistory()
if (dailyBackupMigrationCount > 0) {
  console.log(`[Mind & Progress] 기존 변경 이력에서 일일 백업 ${dailyBackupMigrationCount}개를 복원했습니다.`)
}
startupTiming.mark('backfillDailyBackups')
const initialDailyBackupCount = await ensureDailyBackups()
if (initialDailyBackupCount > 0) {
  console.log(`[Mind & Progress] 오늘의 일일 백업 ${initialDailyBackupCount}개를 생성했습니다.`)
}
startupTiming.mark('ensureDailyBackups')
if (adminBootstrapped) {
  console.log(`[Mind & Progress] 초기 관리자 이메일: ${bootstrapAdminEmail}`)
  if (generatedAdminPassword) {
    console.log(`[Mind & Progress] 최초 실행 임시 관리자 비밀번호: ${generatedAdminPassword}`)
  } else {
    console.log('[Mind & Progress] MNP_ADMIN_PASSWORD 환경변수로 초기 관리자 계정을 생성했습니다.')
  }
  console.log('[Mind & Progress] 로그인 후 즉시 비밀번호를 변경해 주세요.')
}

const groupProjects = createGroupProjects({
  withMutation: (action) => { storageResources.assert('catalog', 'read'); return action() },
  readStoredFile: readFile, newMapId: () => storageResources.current()?.newMapId ?? freshMapId(),
  dataDirectory, replaceFile: replaceFileWithRetry, listMaps, readMap, saveMap,
  readLayout: readDocumentLayout, writeLayout: writeDocumentLayout,
  delegations: aiDelegations, publicDelegation: delegationPublicView, runtimeSnapshot: aiConversationRuntimeSnapshot,
  documentInstructions: groupDocumentInstructions, publicDocumentInstruction: groupDocumentInstructionPublicView,
})
const readDocumentGroups = createDocumentGroupMetadata({
  listMaps, listMapIds: listActiveMapIds, readMap: (id) => readMapProjection(id, {}, ({ map }) => mapFields(map)), readLayout: readDocumentLayout, readProject: groupProjects.read,
})

async function readDocumentGroupsSnapshot(mapIds) {
  // 대상 문서 잠금은 요청이 보유한다. 그룹 설정만 잠그고 배치 원문을 재검증해
  // 다른 문서의 수명주기 전환 때문에 단일 문서 조회가 대기하지 않게 한다.
  for (let retry = 0; retry < 3; retry++) {
    const activeIds = await listActiveMapIds()
    const layout = await readDocumentLayout(activeIds)
    const keys = layout.groups.filter((group) => group.mapIds.some((id) => mapIds.includes(id)))
      .map((group) => ({ key: `state:_group-projects/${group.id}.json`, mode: 'read' }))
    const result = await withResources(keys, async () => {
      const groups = await readDocumentGroups(mapIds, { layout })
      const current = await readDocumentLayout(await listActiveMapIds())
      return JSON.stringify(current) === JSON.stringify(layout) ? groups : null
    })
    if (result) return result
  }
  throw Object.assign(storageResourceError('STORAGE_PROCESSING', '그룹 소속 변경 중입니다. 다시 조회하세요.'), { status: 503, outcome: 'processing' })
}

const aiDialogPreferences = await createAiDialogPreferences({ dataDirectory, replaceFile: replaceFileWithRetry })
const aiWorkspaceSettings = await createAiWorkspaceSettings({
  dataDirectory, readMap,
  readGroups: async () => (await readDocumentLayout((await listMaps()).map((map) => map.id))).groups,
  registry: () => workspacePoolManager.registry,
  isMainMachine: (id) => id === machineRegistry.mainMachineId,
  candidates: aiWorkspaceCandidates, replaceFile: replaceFileWithRetry,
})

const doorayResponsePreferences = await createDoorayResponsePreferences({ dataDirectory, replaceFile: replaceFileWithRetry })
const aiClaudeAccountPolicy = await createAiClaudeAccountPolicy({ dataDirectory, replaceFile: replaceFileWithRetry })
// 계정 메뉴 「AI 위임 규칙」에서 바꾸는 위임 AI 설정. 위임할 때마다 그 시점의 규칙을 한 번 읽어 끝까지 같은 규칙을 쓴다.
const aiDelegationPolicies = await createAiDelegationPolicyStore({ dataDirectory, replaceFile: replaceFileWithRetry })
// 지정 계정에는 메인 PC 푸시만 허용한다. 머신 관리·Runner 토큰 권한은 바꾸지 않는다.
const mobilePushAccess = { mainUserId: String(process.env.MNP_MOBILE_PUSH_MAIN_USER_ID ?? '').trim() }
const sendUserMobilePush = (user, body) => sendMobilePush({ user, body, registry: machineRegistry, originUrl: publicBaseUrl, ...mobilePushAccess,
  sendRemote: (machineId, payload) => machineOperationQueue.enqueue(machineId, {
    method: 'POST', pathname: MOBILE_PUSH_PATH, body: payload, timeoutMs: 20_000,
  }).completion,
})
const doorayResponses = createDoorayResponseIntegration({
  dataDirectory, readStoredRecord, writeStoredRecord, getDoorayApiConfig, listMaps, readMap, readDocumentLayout, groupProjects,
  withMutation: (file, action) => withResources([resourceForFile(file)], () => storageChanges.run(action)),
  withRead: (file, action) => withResources([{ key: resourceForFile(file), mode: 'read' }], action),
  aionUiCandidateBaseUrls, fetchAionUiOn, resolveTargetMachineForUser, normalizeAionUiAgent, normalizeAiConversationRuntime,
  conversationHomeMachineId, machineAccessibleByUser, listComments, saveMap, broadcastEvent, publicUser,
  rememberAiConversationOrigin, persistAiConversationOrigins, readAionUiMessageContent,
  mainMachineId: machineRegistry.mainMachineId,
  publicBaseUrl, sendPush: sendUserMobilePush,
  validatePushTarget: (user, machineId) => resolveMobilePushTarget(user, machineRegistry, machineId, mobilePushAccess),
  // 제안 AI 설정은 기존 독립 큐가 소유한다. 승인 파일의 공동 변경에 섞지 않는다.
  responsePreferences: { ...doorayResponsePreferences,
    put: (...args) => storageChanges.detached(() => doorayResponsePreferences.put(...args)) },
  claudeAccountPolicy: aiClaudeAccountPolicy,
  user: (id) => users.find((user) => user.id === id && user.active !== false && canEdit(user)),
  activeDelegations: (mapId, cardId) => [...aiDelegations.values()].some((delegation) => delegation.mapId === mapId
    && delegation.targetCardId === cardId && !aiDelegationIsTerminal(delegation)),
})

startupTiming.mark('preferencesAndIntegrations')
await upgradeStoredRootHandoffHashes()
startupTiming.mark('rootHandoffHashUpgrade')
await removeLegacyAiCompletionNotifications().catch((error) => console.warn('[AI completion notification cleanup]', error))
startupTiming.mark('removeLegacyAiNotifications')
await cleanupCompletedAiHistory().catch((error) => console.warn('[AI history cleanup deferred]', error))
startupTiming.mark('cleanupCompletedAiHistory')
for (const record of [...storageJournal.records.values()]) await storageChanges.resumeEffects(record)
await storageJournal.cleanup()
startupTiming.mark('storageJournalEffects')

function freshMapId() { return `map-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}` }

async function requestStoragePlan(request, url, body) {
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
  // 표시 메타데이터와 Runner 전송은 콘텐츠 RMW가 아니다. callback은 아래에서 별도 예약·확정한다.
  if (url.pathname === '/api/integrations/aionui/conversation-display/resolve'
    || url.pathname === '/api/integrations/aionui/push-notifications'
    || /^\/api\/integrations\/aionui\/launches\/[^/]+\/(conversation|confirm)$/.test(url.pathname)
    || /^\/api\/integrations\/dooray\/response-approvals\/[^/]+\/repair-link$/.test(url.pathname)
    || url.pathname.startsWith('/api/machines/') || url.pathname.startsWith('/api/ai-workspaces')) return { keys: [] }
  // 대화 보관은 외부 확인 뒤 withAiResources에서 최신 연결을 재검증·확정한다.
  if (request.method === 'DELETE' && /^\/api\/maps\/[^/]+\/cards\/[^/]+\/ai-conversations\/[^/]+$/.test(url.pathname)) return { keys: [] }
  if ((request.method === 'GET' || request.method === 'POST')
    && /^\/api\/maps\/[^/]+\/cards\/[^/]+\/ai-conversations\/(lookup|connect)$/.test(url.pathname)) return { keys: [] }
  if (request.method === 'POST' && /^\/api\/maps\/[^/]+\/cards\/[^/]+\/ai-conversation-starts$/.test(url.pathname)) return { keys: [] }
  const matched = url.pathname.match(/^\/api\/maps\/([^/]+)(\/.*)?$/)
  const mapId = matched ? decodeURIComponent(matched[1]) : null
  const route = mapId && isValidMapId(mapId) && !['trash', 'archive', 'layout', 'order'].includes(mapId)
    ? [matched[0], mapId, matched[2]] : null
  const ids = new Set(route ? [route[1]] : [])
  const states = new Set()
  const notifications = new Set()
  const add = (id) => { if (typeof id === 'string' && isValidMapId(id)) ids.add(id) }
  const transition = write && (/^\/api\/maps\/(?:trash|layout|order)$/.test(url.pathname)
    || request.method === 'POST' && url.pathname === '/api/maps'
    || route && (['/archive', '/restore'].includes(route[2]) || request.method === 'DELETE' && !route[2] || /\/move$/.test(route[2] ?? ''))
    || /^\/api\/(groups|document-reconstructions)(\/|$)/.test(url.pathname))
  const patch = body?.patch
  const restoringContent = write && route?.[2]?.match(/^\/(history|backups\/daily)\/([^/]+)\/restore$/)
  const structure = write && (restoringContent || request.method === 'PUT' && route && !route[2]
    || route?.[2] === '/content-patch' && (patch?.nodeAdds?.length || patch?.nodeDeletes?.length
      || patch?.edgeUpserts?.length || patch?.edgeDeletes?.length || patch?.nodeOrder || patch?.edgeOrder
      || patch?.nodeChanges?.some((node) => Object.hasOwn(node.dataSet ?? {}, 'reference') || node.dataRemove?.includes('reference'))))
  const catalogRead = !write && (/^\/api\/(maps|groups|document-groups|document-reconstructions)$/.test(url.pathname)
    || /^\/api\/(groups|document-reconstructions|shared-knowledge)\//.test(url.pathname) || ['/api/maps/archive', '/api/maps/trash'].includes(url.pathname))
  const catalog = transition ? 'write' : structure || catalogRead || write && /group-document-instructions|\/ai-|\/integrations\/aionui/.test(url.pathname) ? 'read' : null
  // 첫 호출에서는 catalog 종류만 결정한다. 실제 집합 탐색은 catalog 획득 후 다시 수행한다.
  if (catalog && !storageResources.holds('catalog', catalog)) return { catalog }
  if (transition) {
    states.add('state:_map-order.json')
    states.add('state:_document-lifecycle.json')
  }
  let newMapId = null
  if (write && (url.pathname === '/api/maps' || /^\/api\/groups\//.test(url.pathname))) {
    newMapId = request.storageNewMapId ??= freshMapId(); add(newMapId)
  }
  if (write) {
    add(body?.mapId); add(body?.targetMapId); add(body?.parentMapId)
    for (const id of body?.mapIds ?? []) add(id)
    const action = route?.[2]?.match(/^\/ai-delegations\/([^/]+)/)
    const delegation = action ? aiDelegations.get(decodeURIComponent(action[1])) : null
    if (delegation) { add(delegation.mapId); add(delegation.parentMapId) }
  }
  if (!write && route?.[2] === '/ai-delegations') {
    states.add(resourceForFile(aiDelegationsFile))
    states.add('state:_ai-delegation-request-failures.json')
    for (const item of aiDelegations.values()) if (item.mapId === mapId || item.parentMapId === mapId) add(item.mapId)
  }
  const group = url.pathname.match(/^\/api\/groups\/([^/]+)/)
  if (group && write) states.add(`state:_group-projects/${decodeURIComponent(group[1])}.json`)
  if (group && !write) {
    // 그룹 문맥에 포함되는 메모리 상태도 journal 확정 이후에만 조회한다.
    states.add(resourceForFile(aiDelegationsFile))
    states.add(resourceForFile(groupDocumentInstructionsFile))
  }
  const layout = url.pathname.match(/^\/api\/card-layouts(?:\/([^/]+))?/)
  if (layout) {
    if (write) states.add('state:_card-layout-requests.json')
    if (layout[1]) {
      const user = getCurrentUser(request)
      try { add((await cardLayoutRequests.get(decodeURIComponent(layout[1]), publicUser(user))).mapId) } catch { /* 라우트가 권한·존재 오류를 반환한다. */ }
    }
  }
  if (url.pathname.startsWith('/api/document-reconstructions')) {
    if (write) states.add('state:_document-reconstruction-requests.json')
    for (const id of url.searchParams.getAll('mapId')) add(id)
    for (const source of body?.plan?.sources ?? []) add(source.mapId)
    for (const target of body?.plan?.targets ?? []) add(`map-reorg-${createHash('sha256').update(`${body.plan.id}/${target.key}`).digest('hex').slice(0, 20)}`)
    const operation = documentReconstruction.get(url.pathname.split('/')[3])
    for (const source of operation?.sources ?? []) add(source.mapId)
    for (const id of operation?.targetMapIds ?? []) add(id)
    const requestId = url.pathname.match(/\/requests\/([^/]+)/)?.[1]
    if (requestId) { try { for (const id of reconstructionRequests.get(requestId).mapIds) add(id) } catch { /* 라우트에서 처리 */ } }
  }
  const launch = url.pathname.match(/^\/api\/integrations\/aionui\/launches\/([^/]+)\/conversation$/)
  const pendingLaunch = launch ? aiConversationLaunches.get(sessionTokenKey(decodeURIComponent(launch[1]))) : null
  if (pendingLaunch) add(pendingLaunch.mapId)
  if (write && (body?.cardLayoutRequestId || pendingLaunch?.cardLayoutRequestId)) states.add('state:_card-layout-requests.json')
  if (write && (body?.reconstructionRequestId || pendingLaunch?.reconstructionRequestId)) states.add('state:_document-reconstruction-requests.json')
  if (write && url.pathname === '/api/integrations/aionui/workspaces') states.add(resourceForFile(aiWorkspaceHistoriesFile))
  const moving = write && /\/cards\/[^/]+\/move$/.test(url.pathname)
  const deleting = write && request.method === 'DELETE' && url.pathname === '/api/maps/trash'
  if (deleting) for (const map of await listMaps({ trashedOnly: true })) add(map.id)
  const initial = new Set(ids)
  // 구조 변경은 catalog를 공유하므로 탐색 중 Ref 집합이 늘어나지 않는다.
  if (moving || url.pathname.startsWith('/api/document-reconstructions')) {
    for (const summary of await listMaps({ includeArchived: true, includeTrashed: true, includePending: true })) {
      const map = await readMap(summary.id)
      if (map?.nodes.some((node) => initial.has(node.data?.reference?.mapId))) add(map.id)
    }
  }
  for (const id of [...ids]) {
    const selectedCard = !write && !route?.[2] ? url.searchParams.get('readCard') : null
    const targets = await readMapProjection(id, {}, ({ map }) => referenceTargets(map, selectedCard))
    for (const target of targets ?? []) add(target.mapId)
  }
  for (const node of [...(body?.map?.nodes ?? []), ...(patch?.nodeAdds ?? [])]) add(node.data?.reference?.mapId)
  for (const node of patch?.nodeChanges ?? []) add(node.dataSet?.reference?.mapId)
  if (restoringContent) {
    const snapshot = restoringContent[1] === 'history'
      ? await readMapRevision(route[1], decodeURIComponent(restoringContent[2]))
      : await readDailyBackup(route[1], decodeURIComponent(restoringContent[2]))
    for (const node of snapshot?.map?.nodes ?? []) add(node.data?.reference?.mapId)
  }
  for (const target of body?.plan?.targets ?? []) for (const node of target.nodes ?? []) add(node.data?.reference?.mapId)
  const aiMutation = write && (/\/ai-|\/integrations\/aionui\/|group-document-instructions/.test(url.pathname) || moving || deleting)
  if (aiMutation) for (const file of sharedAiStateFiles) states.add(resourceForFile(file))
  if (write && ['/api/integrations/aionui/attributions', '/api/integrations/aionui/external-conversation-launches'].includes(url.pathname)) {
    const user = getCurrentUser(request)
    if (user) states.add(`state:_dooray-responses/${user.id}.json`)
  }
  if (moving || deleting || write && request.method === 'DELETE' && /\/comments\/[^/]+$/.test(url.pathname)) {
    for (const user of users) notifications.add(`notification:${user.id}`)
    for (const file of await readdir(notificationsDirectory).catch((error) => { if (error.code === 'ENOENT') return []; throw error })) {
      if (file.endsWith('.json')) notifications.add(`notification:${file.slice(0, -5)}`)
    }
  }
  if (url.pathname.startsWith('/api/notifications/') && write) {
    const user = getCurrentUser(request)
    if (user) notifications.add(`notification:${user.id}`)
  }
  const keys = [...ids].map((id) => ({ key: `doc:${id}`, mode: write ? 'write' : 'read' }))
  keys.push(...[...states].map((key) => ({ key, mode: write ? 'write' : 'read' })), ...notifications)
  const transactional = write && (Boolean(route) && (!/\/ai-|\/group-document-instructions/.test(route[2] ?? '')
      || /^\/cards\/[^/]+\/ai-conversations\/primary$/.test(route[2] ?? ''))
    || transition || Boolean(layout) || url.pathname.startsWith('/api/notifications/'))
  return { catalog, keys, newMapId, transactional }
}

const storageRequestDeadlines = new Map()
const launchCallbackReservations = new Map()
async function withStorageRequest(request, response, operation) {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  // 위임 종료의 결과 보존 반환은 작업공간 Git 검증 때문에 오래 걸릴 수 있어 다중 자원 요청과 같은 저장 기한을 준다.
  // 기존 작업 재개도 새 작업공간 배정(Git 준비) 뒤에 위임 기록을 저장하므로 같은 저장 기한을 준다.
  const multi = /\/document-reconstructions(?:\/|$)|\/cards\/[^/]+\/move$|\/ai-delegations\/[^/]+\/(?:close|recover)$/.test(pathname)
  const lifecycle = multi || /\/archive$|\/trash$|\/restore$|^\/api\/groups(?:\/|$)/.test(pathname)
  const id = String(request.headers['idempotency-key'] ?? '')
  const resultOnly = request.headers['x-mnp-result-only'] === '1'
  const recorded = /^mnpw:\d{13}:[a-f0-9]{32}$/.test(id) && storageJournal.records.has(storageJournal.transactionId(id))
  const supplied = Number(request.headers['x-mnp-deadline-at'])
  let admission = resultOnly || recorded ? null : storageRequestDeadlines.get(id)
  const budget = createStorageBudget({ multi, waitMs: lifecycle ? 10_000 : 5_000, requestId: /^mnpw:\d{13}:[a-f0-9]{32}$/.test(id) ? id : '',
    deadlineAt: resultOnly || recorded ? undefined : Math.min(admission?.deadlineAt ?? Infinity, supplied > 0 ? supplied : Infinity) })
  if (!resultOnly && !recorded && /^mnpw:\d{13}:[a-f0-9]{32}$/.test(id)) {
    admission ??= { deadlineAt: budget.deadlineAt, queueWaitMs: 0 }
    budget.queueWaitMs = admission.queueWaitMs
    storageRequestDeadlines.set(id, admission)
    for (const [key, value] of storageRequestDeadlines) {
      if (value.deadlineAt < Date.now() - 86_400_000) storageRequestDeadlines.delete(key)
      else break
    }
  }
  const cancel = () => { if (!response.writableFinished) budget.cancel() }
  request.once('aborted', cancel); response.once('close', cancel)
  const timer = setTimeout(() => {
    if (budget.preparing && id && !response.headersSent && !response.destroyed) {
      sendJson(response, 202, { requestId: id, outcome: 'processing', code: 'REQUEST_PROCESSING', retryAfterMs: 250 })
    }
  }, budget.remaining())
  try { return await withStorageBudget(budget, () => executeStorageRequest(request, response, operation)) }
  finally {
    if (admission) admission.queueWaitMs = Math.max(admission.queueWaitMs, budget.queueWaitMs)
    clearTimeout(timer); request.off('aborted', cancel); response.off('close', cancel)
    budget.finish(budget.outcome ?? (budget.preparing ? 'committed-or-recovering' : response.statusCode >= 400 ? 'not-applied' : 'read-or-external'))
  }
}

async function executeStorageRequest(request, response, operation) {
  const timing = request.storageTiming = startRequestTiming(request, response)
  const acquire = (keys, action) => {
    const started = performance.now()
    return withResources(keys, (scope) => {
      timing.addDuration('mutationWaitMs', performance.now() - started)
      return action(scope)
    })
  }
  const url = new URL(request.url ?? '/', 'http://localhost')
  const budget = currentStorageBudget()
  try {
    const write = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
    const body = write && String(request.headers['content-type'] ?? '').includes('application/json') ? await readJsonBody(request) : null
    const binary = write && body === null && request.method === 'POST' && /^\/api\/maps\/[^/]+\/images$/.test(url.pathname)
      ? await readBinaryBody(request, imageAssetMaxBytes) : null
    const requestId = String(request.headers['idempotency-key'] ?? '')
    const resultOnly = request.headers['x-mnp-result-only'] === '1'
    if (requestId || resultOnly) {
      const runner = authorizeRunnerMcpRequest({ request, pathname: url.pathname, machineRegistry,
        conversationOrigins: aiConversationOrigins, transientAttributions: aiAttributions.values(), conversationAttributions: aiConversationAttributions.values(), attributionForToken: (key) => aiAttributions.get(key), users })
      if (runner.kind === 'rejected') throw storageRequestError(runner.code, runner.status)
      if (runner.kind === 'authorized') {
        request.headers.authorization = `Bearer ${integrationToken}`
        request.headers['x-mnp-ai-editor-id'] = runner.owner.id
      }
      if (hasValidIntegrationBearer(request) && !integrationIdentityAllowed(request)) throw storageRequestError('AI_INTEGRATION_IDENTITY_MISMATCH', 403)
      const user = getCurrentUser(request)
      const declared = integrationRequestScope(request)
      const attribution = aiAttributions.get(sessionTokenKey(String(request.headers['x-mnp-ai-attribution'] ?? '')))
      if (!user) throw storageRequestError('REQUEST_UNAUTHORIZED', 401)
      if (!canEdit(user) || [declared.editorId, attribution?.startedBy].filter(Boolean)
        .some((id) => !users.some((candidate) => candidate.id === id && candidate.active !== false && canEdit(candidate)))) {
        throw storageRequestError('REQUEST_FORBIDDEN', 403)
      }
      const scope = { editorId: user.id, conversationId: attribution?.conversationId ?? declared.conversationId,
        attributionMapId: attribution?.mapId ?? String(request.headers['x-mnp-write-map-id'] ?? declared.mapId),
        attributionCardId: attribution?.cardId ?? String(request.headers['x-mnp-write-card-id'] ?? declared.cardId), authorName: user.name }
      const logical = { requestId, scope, digest: storageDigest({ schemaVersion: 1, method: request.method,
        route: url.pathname, query: [...url.searchParams].sort(), payload: binary ? { sha256: createHash('sha256').update(binary).digest('hex'),
          contentType: request.headers['content-type'] } : body, scope }),
        intentDigest: String(request.headers['x-mnp-intent-digest'] ?? '') }
      const existing = storageJournal.lookup(logical, resultOnly)
      if (existing) return sendJson(response, existing.status, existing.body, existing.headers)
      request.storageLogicalRequest = logical
    }
    const action = request.method === 'POST' && url.pathname.match(/^\/api\/maps\/[^/]+\/ai-delegations\/([^/]+)\/(recover|refresh|retry-report|finalize-coordination|supersede|close)$/)
    if (action) {
      const current = aiDelegations.get(decodeURIComponent(action[1]))
      const asynchronous = action[2] === 'recover' && (current?.integrationRecoveryRequest
        || aiDelegationRecoveryAvailability(current)?.recommendedAction === 'retry-integration')
        || action[2] === 'refresh' && integrationRecoveryPending(current)
      // 기존 폴링 대기는 자원을 획득하기 전에 수행한다. 폴러의 확정을 막고 기다리지 않는다.
      if (!asynchronous) for (let wait = 0; aiDelegationPollRunning && wait < 100; wait++) await new Promise((resolve) => setTimeout(resolve, 25))
      if (!asynchronous && !aiDelegationPollRunning) {
        const id = decodeURIComponent(action[1])
        if (!aiDelegationActions.has(id)) {
          aiDelegationActions.add(id)
          request.storageDelegationActionId = id
        }
      }
    }
    const initial = await requestStoragePlan(request, url, body)
    if (budget && (initial.catalog || (initial.keys?.length ?? 0) > 1)) budget.waitMs = 10_000
    const execute = async () => {
      // Ref 집합은 잠금 전후 대조한다. 늦게 발견한 키를 보유 중인 키 뒤에 추가하지 않는다.
        const plan = await requestStoragePlan(request, url, body)
        if (budget && (plan.keys?.length ?? 0) > 1) budget.waitMs = 10_000
        const result = await acquire(plan.keys ?? [], async (scope) => {
          const verified = await requestStoragePlan(request, url, body)
          if ((verified.keys ?? []).some((item) => !storageResources.holds(typeof item === 'string' ? item : item.key, typeof item === 'string' ? 'write' : item.mode))) return { retry: true }
          scope.newMapId = plan.newMapId
          if (!plan.transactional) {
            if (request.storageLogicalRequest) throw storageRequestError('REQUEST_ROUTE_UNSUPPORTED', 400)
            return { value: await operation() }
          }
          let reply
          const value = await storageChanges.run(async (change) => { const value = await operation(); reply = () => change.response?.(); return value },
            { request: request.storageLogicalRequest })
          if (!response.headersSent && !response.destroyed) reply?.()
          return { value }
        })
        return result
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      budget?.assert()
      if (budget) budget.retries = Math.min(2, Math.max(0, Number(request.headers['x-mnp-retry-count']) || 0)) + attempt
      const result = initial.catalog ? await acquire([{ key: 'catalog', mode: initial.catalog }], execute) : await execute()
      if (!result.retry) return result.value
    }
    throw storageResourceError('RESOURCE_SET_CHANGED', '문서 참조 집합이 변경되었습니다. 최신 상태를 다시 조회하세요.')
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (budget) budget.outcome = error.outcome
    console.error('[Storage request]', JSON.stringify({ requestId: budget?.requestId, code: error.code ?? 'STORAGE_WRITE_FAILED', phase: budget?.phase, outcome: error.outcome }))
    if (!response.headersSent && !response.destroyed) sendJson(response, error.status ?? (error.message === 'PAYLOAD_TOO_LARGE' ? 413 : error instanceof SyntaxError ? 400 : 500), {
      error: error.storageResourceError ? error.message : '요청을 저장하지 못했습니다.', code: error.code ?? 'STORAGE_WRITE_FAILED',
      ...(error.storageResourceError ? { outcome: error.outcome ?? 'not-applied', retryable: error.retryable ?? false,
        reasonCode: error.code, ...(error.retryAfterMs ? { retryAfterMs: error.retryAfterMs } : {}) } : {}),
      ...(request.headers['idempotency-key'] ? { requestId: request.headers['idempotency-key'],
        outcome: error.outcome ?? (error.code === 'RECOVERY_REQUIRED' ? 'processing' : 'not-applied'),
        reasonCode: error.code ?? 'STORAGE_WRITE_FAILED', retryable: error.retryable ?? false,
        ...(error.transactionId ? { transactionId: error.transactionId } : {}) } : {}),
    })
  } finally {
    storageJournal.release(request.storageLogicalRequest)
    if (request.storageDelegationActionId) aiDelegationActions.delete(request.storageDelegationActionId)
  }
}

const server = createServer(runtimeLifecycle.request((request, response) => withStorageRequest(request, response, async () => {
  const requestTiming = request.storageTiming
  const loopbackLocation = localLoopbackRedirectLocation(request)
  if (loopbackLocation) {
    response.writeHead(307, {
      Location: loopbackLocation,
      'Cache-Control': 'no-store',
    })
    response.end()
    return
  }
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`)
  const runnerMcpAccess = authorizeRunnerMcpRequest({
    request,
    pathname: url.pathname,
    machineRegistry,
    conversationOrigins: aiConversationOrigins,
    transientAttributions: aiAttributions.values(),
    conversationAttributions: aiConversationAttributions.values(),
    attributionForToken: (key) => aiAttributions.get(key),
    users,
  })
  if (runnerMcpAccess.kind === 'rejected') {
    return sendJson(response, runnerMcpAccess.status, {
      error: runnerMcpAccess.error,
      code: runnerMcpAccess.code,
    })
  }
  if (runnerMcpAccess.kind === 'authorized') {
    // 머신 토큰은 검증된 대화에서만 기존 연동 권한으로 승격한다.
    // 이후 라우트는 기존 로컬 MCP와 같은 사용자 귀속·권한 검사를 그대로 사용한다.
    request.headers.authorization = `Bearer ${integrationToken}`
    request.headers['x-mnp-ai-editor-id'] = runnerMcpAccess.owner.id
  }
  if (hasValidIntegrationBearer(request) && !integrationIdentityAllowed(request)) {
    return sendJson(response, 403, { code: 'AI_INTEGRATION_IDENTITY_MISMATCH', error: '요청 편집자와 대화 시작 기록이 일치하지 않습니다.' })
  }
  let delegationActionId = null

  try {
    const writableMapRoute = url.pathname.match(/^\/api\/maps\/([^/]+)(\/.*)?$/)
    if (writableMapRoute && !['GET', 'HEAD', 'OPTIONS'].includes(request.method) && writableMapRoute[2] !== '/archive') {
      const mapId = decodeURIComponent(writableMapRoute[1])
      const metadata = documentReconstruction.metadata(mapId)
      const restoringArchivedTrash = request.method === 'POST' && writableMapRoute[2] === '/restore'
        && metadata.archivedAt && metadata.trashedAt && !metadata.reconstructionPending
      if (isValidMapId(mapId) && documentReconstruction.isUnavailable(mapId) && !restoringArchivedTrash) {
        if (!requireUser(request, response)) return
        documentReconstruction.assertWritable(mapId)
      }
    }
    const trashPreviewRoute = url.pathname.match(/^\/api\/maps\/(map-[a-zA-Z0-9_-]+)\/trash-preview$/)
    if (trashPreviewRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 휴지통 이동 전 참조를 확인할 수 있습니다.' })
      return sendJson(response, 200, await documentTrashReview.inspect(trashPreviewRoute[1]))
    }
    const archiveRoute = url.pathname.match(/^\/api\/maps\/(map-[a-zA-Z0-9_-]+)\/archive$/)
    if (url.pathname === '/api/maps/archive' && request.method === 'GET') {
      if (!requireUser(request, response)) return
      return sendJson(response, 200, { maps: await listMaps({ archivedOnly: true }) })
    }
    if (archiveRoute && request.method === 'PATCH') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 문서를 보관하거나 복원할 수 있습니다.' })
      const map = await documentReconstruction.archive(archiveRoute[1], await readJsonBody(request), publicUser(user))
      broadcastMapChange(request, map.id, map.archivedAt ? 'archived' : 'archive-restored', user)
      const maps = await listMaps()
      return sendJson(response, 200, { map, maps, documentLayout: await readDocumentLayout(maps.map((m) => m.id)) })
    }
    if (archiveRoute && request.method === 'DELETE') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 보관 문서를 휴지통으로 이동할 수 있습니다.' })
      const body = await readJsonBody(request)
      return await groupProjects.exclusive(async () => {
        groupProjects.assertCanTrash(archiveRoute[1])
        await documentTrashReview.assertReviewed(archiveRoute[1], body?.referenceVersion)
        const map = await documentReconstruction.setArchivedTrash(archiveRoute[1], { ...body, trashed: true }, publicUser(user))
        broadcastMapChange(request, map.id, 'trashed', user)
        return sendJson(response, 200, { trashedId: map.id, map })
      })
    }
    if (url.pathname === '/api/card-layouts' || url.pathname.startsWith('/api/card-layouts/')) {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 배치 제안을 사용할 수 있습니다.' })
      const actor = publicUser(user)
      const parts = url.pathname.slice('/api/card-layouts'.length).split('/').filter(Boolean).map(decodeURIComponent)
      if (request.method === 'GET' && !parts.length) return sendJson(response, 200, { requests: cardLayoutRequests.list(url.searchParams.get('mapId'), actor) })
      if (request.method === 'GET' && parts.length === 1) return sendJson(response, 200, await cardLayoutRequests.get(parts[0], actor))
      if (request.method === 'POST') {
        const body = await readJsonBody(request)
        if (!parts.length) return sendJson(response, 201, await cardLayoutRequests.create(body, actor))
        const [id, action] = parts
        if (parts.length !== 2) return sendJson(response, 404, { error: '배치 요청 경로를 확인하세요.' })
        if (action === 'capture') return sendJson(response, 200, await cardLayoutRequests.capture(id, body, actor))
        if (action === 'proposal') return sendJson(response, 200, await cardLayoutRequests.submit(id, body, actor))
        if (action === 'preview') return sendJson(response, 200, await cardLayoutRequests.preview(id, actor, body))
        if (['measure', 'verify'].includes(action)) return sendJson(response, 200, await cardLayoutRequests.inspect(id, body, action === 'verify', actor))
        if (action === 'cancel') return sendJson(response, 200, await cardLayoutRequests.cancel(id, actor))
        if (action === 'apply') {
          const result = await cardLayoutRequests.apply(id, body, actor)
          broadcastMapChange(request, result.mapId, 'card-layout', user)
          return sendJson(response, 200, result)
        }
      }
      return sendJson(response, 404, { error: '지원하지 않는 배치 요청입니다.' })
    }
    if (url.pathname === '/api/document-reconstructions' || url.pathname.startsWith('/api/document-reconstructions/')) {
      const user = requireUser(request, response)
      if (!user) return
      const suffix = url.pathname.slice('/api/document-reconstructions'.length)
      if (request.method === 'GET') {
        if (suffix === '/choices') return sendJson(response, 200, await documentReconstruction.choices({ groupId: url.searchParams.get('groupId'), mapId: url.searchParams.get('mapId') }))
        if (suffix === '/requests') return sendJson(response, 200, { requests: reconstructionRequests.list() })
        if (/^\/requests\/[^/]+$/.test(suffix)) {
          const record = reconstructionRequests.get(decodeURIComponent(suffix.split('/')[2]))
          if (!record.conversation?.id) return sendJson(response, 200, record)
          const display = await resolveAiConversationDisplay(record.conversation.id, conversationHomeMachineId(record.conversation.id, record.conversation))
          return sendJson(response, 200, {
            ...record,
            conversation: {
              ...record.conversation,
              name: display.name,
              displayLabel: display.displayLabel,
              displaySource: display.source,
            },
          })
        }
        if (suffix === '/context') return sendJson(response, 200, await documentReconstruction.context(url.searchParams.getAll('mapId')))
        if (!suffix) return sendJson(response, 200, { operations: documentReconstruction.list() })
        const record = documentReconstruction.get(decodeURIComponent(suffix.slice(1)))
        return sendJson(response, record ? 200 : 404, record ?? { error: '전환 이력을 찾을 수 없습니다.' })
      }
      if (request.method === 'POST' && suffix === '/preview') {
        const body = await readJsonBody(request)
        return sendJson(response, 200, await documentReconstruction.preview(body.plan))
      }
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 문서 재구성을 적용하거나 되돌릴 수 있습니다.' })
      if (request.method === 'POST' && ['/measure-layout', '/verify-layout'].includes(suffix)) {
        const body = await readJsonBody(request)
        return sendJson(response, 200, await documentReconstruction.inspectRenderedLayout(body.plan, body.previewHash, body.measurements, suffix === '/verify-layout', publicUser(user)))
      }
      if (request.method === 'POST' && suffix === '/requests') return sendJson(response, 201, await reconstructionRequests.create(await readJsonBody(request), publicUser(user)))
      if (request.method === 'POST' && /^\/requests\/[^/]+\/proposal$/.test(suffix)) return sendJson(response, 200, await reconstructionRequests.submit(decodeURIComponent(suffix.split('/')[2]), await readJsonBody(request), publicUser(user)))
      if (request.method === 'POST' && (suffix === '/apply' || /^\/[^/]+\/rollback$/.test(suffix))) {
        const body = await readJsonBody(request)
        const operation = suffix === '/apply'
          ? await documentReconstruction.apply(body.plan, publicUser(user), body.previewHash)
          : await documentReconstruction.rollback(decodeURIComponent(suffix.split('/')[1]), publicUser(user))
        for (const mapId of [...operation.sources.map((source) => source.mapId), ...operation.targetMapIds]) broadcastMapChange(request, mapId, 'reconstructed', user)
        const maps = await listMaps()
        return sendJson(response, 200, { operation, maps, documentLayout: await readDocumentLayout(maps.map((map) => map.id)) })
      }
      return sendJson(response, 404, { error: '지원하지 않는 재구성 작업입니다.' })
    }
    const failureResolutionRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-delegation-request-failures\/([^/]+)\/(resolve|recheck|close)$/)
    if (failureResolutionRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendAiDelegationResponse(response, 403, 'AI_DELEGATION_EDITOR_REQUIRED', '편집자만 접수 실패 기록을 처리할 수 있습니다.')
      const mapId = decodeURIComponent(failureResolutionRoute[1])
      const failureId = decodeURIComponent(failureResolutionRoute[2])
      const failure = aiDelegationRequestFailures.get(failureId)
      if (!failure || failure.parentMapId !== mapId) return sendAiDelegationResponse(response, 404, 'AI_DELEGATION_REQUEST_FAILURE_NOT_FOUND', '접수 실패 기록을 찾을 수 없습니다.')
      const [parent, target] = await Promise.all([readMap(mapId), readMap(failure.mapId)])
      if (!parent || !target || parent.trashedAt || target.trashedAt
        || !parent.nodes.some(node => node.id === failure.parentCardId)
        || !target.nodes.some(node => node.id === failure.targetCardId)) return sendAiDelegationResponse(response, 404, 'AI_DELEGATION_CARD_NOT_FOUND', '접수 실패의 상위 또는 대상 카드를 찾을 수 없습니다.')
      const body = await readJsonBody(request)
      try {
        if (failureResolutionRoute[3] === 'close') {
          const result = await aiDelegationRequestFailures.close({ mapId, failureId,
            expectedUpdatedAt: body.expectedUpdatedAt, reason: body.reason, note: body.note,
            confirmNotExecuted: body.confirmNotExecuted, actorId: user.id }, aiDelegations)
          broadcastEvent({ type: 'ai-delegation-request-resolved', mapId, requestFailure: result.requestFailure })
          return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REQUEST_FAILURE_CLOSED',
            result.requestFailure.retryVerification.message, { ...result, executionRequested: false, cardChanged: false })
        }
        if (failureResolutionRoute[3] === 'recheck') {
          const result = await aiDelegationRequestFailures.recheck({ mapId, failureId,
            expectedUpdatedAt: body.expectedUpdatedAt, actorId: user.id }, aiDelegations)
          if (result.requestFailure.resolvedByDelegationId) broadcastEvent({ type: 'ai-delegation-request-resolved', mapId, requestFailure: result.requestFailure })
          return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REQUEST_FAILURE_CHECKED',
            result.requestFailure.retryVerification.message, { ...result, executionRequested: false, cardChanged: false })
        }
        const result = await aiDelegationRequestFailures.resolve({
          mapId, failureId, replacementDelegationId: String(body.replacementDelegationId ?? '').trim(),
          expectedUpdatedAt: body.expectedUpdatedAt, confirmSameWork: body.confirmSameWork,
          note: body.note, actorId: user.id,
        }, aiDelegations)
        broadcastEvent({ type: 'ai-delegation-request-resolved', mapId, requestFailure: result.requestFailure })
        return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REQUEST_FAILURE_RESOLVED',
          '정상 재접수와 연결해 현재 실패 표시를 해제했습니다. 실패 이력·카드·AI 실행은 보존했습니다.',
          { ...result, executionRequested: false, cardChanged: false })
      } catch (error) {
        if (!error?.reasonCode) throw error
        return sendAiDelegationResponse(response, error.status, error.reasonCode, error.message)
      }
    }
    const actionRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-delegations\/([^/]+)\/(recover|refresh|retry-report|finalize-coordination|supersede|close)$/)
    if (actionRoute && request.method === 'POST') {
      const id = decodeURIComponent(actionRoute[2])
      const current = aiDelegations.get(id)
      const asynchronousRecovery = (actionRoute[3] === 'recover' && (current?.integrationRecoveryRequest
        || aiDelegationRecoveryAvailability(current)?.recommendedAction === 'retry-integration'))
        || (actionRoute[3] === 'refresh' && integrationRecoveryPending(current))
      const reservedHere = request.storageDelegationActionId === id
      if (!reservedHere && ((!asynchronousRecovery && aiDelegationPollRunning)
        || (aiDelegationActions.has(id) && !(asynchronousRecovery && integrationRecoveryPending(current))))) return sendJson(response, 409, { error: '위임 상태를 처리 중입니다. 잠시 후 다시 확인하세요.', code: 'AI_DELEGATION_ACTION_BUSY' })
      if (!aiDelegationActions.has(id)) {
        aiDelegationActions.add(id)
        delegationActionId = id
      }
      if (actionRoute[3] !== 'recover') {
        const user = requireUser(request, response)
        if (!user) return
        if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 위임 상태를 처리할 수 있습니다.' })
        const delegation = aiDelegations.get(id)
        if (!delegation || (delegation.parentMapId ?? delegation.mapId) !== decodeURIComponent(actionRoute[1])) return sendJson(response, 404, { error: '위임을 찾을 수 없습니다.' })
        const body = await readJsonBody(request)
        const retryReport = actionRoute[3] === 'retry-report'
        const finalizeCoordination = actionRoute[3] === 'finalize-coordination'
        const supersede = actionRoute[3] === 'supersede'
        const close = actionRoute[3] === 'close'
        // 대상 대화가 삭제된 한도 대기 위임은 대상 카드 연결도 지워졌을 수 있다. 상태 다시 확인은 실행하지 않고 상태 조회·삭제 근거 기록만 하므로
        // 이 후보에 한해 대화 연결 검사 없이 진행한다(사용자·상위 카드 권한과 버전 확인은 그대로).
        const deletedTargetRefresh = actionRoute[3] === 'refresh' && aiDelegationDeletedTargetReleaseCandidate(delegation, { requireEvidence: false })
        const validated = await validateAiDelegationAction(request, delegation, body, retryReport || finalizeCoordination, { requireConversationLinks: !supersede && !close && !deletedTargetRefresh })
        if (actionRoute[3] === 'refresh' && integrationRecoveryPending(delegation)) return sendJson(response, 200, {
          delegation: delegationPublicView(delegation), executionRequested: false, cardChanged: false,
        })
        if (!retryReport && !finalizeCoordination && !supersede && !close) {
          if (body.acknowledgeResultHash !== undefined) {
            const source = delegationSourceForRequest(integrationRequestScope(request), delegation.parentMapId ?? delegation.mapId)
            if (validated.human || !source || source.cardId !== delegation.parentCardId) return sendJson(response, 403, { error: '담당 상위 AI 대화에서만 결과 수신을 확인할 수 있습니다.' })
            if (body.expectedUpdatedAt !== delegation.updatedAt) return sendJson(response, 409, { error: '최신 위임 상태를 조회한 뒤 수신 확인하세요.' })
            if (await documentCoordinationPending(delegation)) return sendJson(response, 409, { error: '미완료 하위 업무가 남아 문서 조정 결과를 수신 완료로 처리할 수 없습니다.' })
            const patch = acknowledgeAiDelegationReport(delegation, { conversationId: source.conversationId, resultHash: body.acknowledgeResultHash })
            const acknowledged = await updateAiDelegation(id, patch)
            const archived = await archiveAiDelegationReport(acknowledged)
            return sendJson(response, 200, { delegation: delegationPublicView(archived), executionRequested: false, resultAcknowledged: true, cardChanged: false })
          }
          // 대상 대화가 삭제된 한도 대기 위임은 기다려도 이어 갈 수 없다. 삭제가 확인되면 근거를 남겨 사용자 종료·작업공간 반환을 연다.
          // 조회 실패는 삭제 근거가 아니므로 기존 상태 확인만 계속한다.
          let refreshTarget = delegation
          if (!aiDelegationTargetConversationMissing(delegation) && aiDelegationDeletedTargetReleaseCandidate(delegation, { requireEvidence: false })) {
            try {
              if (await aiDelegationTargetConversationDeleted(delegation)) refreshTarget = await recordAiDelegationTargetConversationMissing(delegation, 'refresh')
            } catch (error) {
              throwIfRuntimeStopping(error, runtimeLifecycle.signal)
              if (error?.storageResourceError) throw error
            }
          }
          let refreshed
          try {
            refreshed = await refreshSuspendedAiDelegation(refreshTarget)
          } catch (error) {
            if (!isRunnerOperationRejected(error)) throw error
            const runnerRejection = aiDelegationReadsChildOperation(delegation)
              ? aiDelegationRunnerRejectionPatch(delegation, error, {
                operationId: delegation.childOperationId ?? delegation.id, machineId: delegationTargetMachineId(delegation),
              })
              : null
            const current = runnerRejection ? await updateAiDelegation(id, runnerRejection) : aiDelegations.get(id) ?? delegation
            return sendJson(response, 409, {
              error: '서브 머신 Runner가 이 위임의 실행 ID 조회를 거부해 실행 상태를 확인할 수 없습니다. 저장된 상태와 결과는 그대로 두었고 AI를 다시 실행하지 않았습니다. 대상 AI 대화가 끝났다면 카드의 AI 위임 영역에서 사용자 종료로 정리하세요.',
              code: 'AI_DELEGATION_RUNNER_REJECTED',
              delegation: delegationPublicView(current),
              executionRequested: false,
              storedStatePreserved: true,
            })
          }
          return sendJson(response, 200, { delegation: delegationPublicView(refreshed), executionRequested: false })
        }
        if (close) {
          if (body.confirmClosedWithoutCompletion !== true || body.confirmResultReportDiscarded !== true) {
            return sendJson(response, 400, { error: '완료 처리와 결과 보고 없이 위임 기록을 종료할지 모두 확인해야 합니다.' })
          }
          const reason = String(body.reason ?? '').trim()
          const note = String(body.note ?? '').trim()
          if (!['result-invalidated', 'conversation-removed', 'no-longer-needed'].includes(reason)) return sendJson(response, 400, { error: '사용자 종료 사유를 선택하세요.' })
          if (note.length < 3 || note.length > 1000) return sendJson(response, 400, { error: '사용자 종료 감사 메모를 3자 이상 1000자 이하로 입력하세요.' })
          const closure = aiDelegationClosureAvailability(delegation)
          if (!closure?.closeAvailable) {
            return sendJson(response, 409, { error: closure?.reason === 'workspace-changes-preserved'
              ? '작업공간에 보존할 변경이 있어 위임을 종료할 수 없습니다. 기존 작업을 복구하거나 작업공간을 먼저 안전하게 정리하세요.'
              : '실행 또는 복구 가능성이 남은 위임은 사용자 종료할 수 없습니다. 상태를 다시 확인하세요.' })
          }
          const releasePreserved = closure.workspaceReleaseRequired === true
          const quarantinedRelease = releasePreserved && closure.quarantinedRelease === true
          const targetDeletedRelease = releasePreserved && closure.targetDeletedRelease === true
          if ((!releasePreserved || quarantinedRelease || targetDeletedRelease) && body.trackedEolRecovery !== undefined) return sendJson(response, 400, {
            error: '줄바꿈 복구는 통합 중단 결과의 명시적인 보존 반환에만 지정할 수 있습니다.' })
          if (targetDeletedRelease && reason !== 'conversation-removed') return sendJson(response, 400, {
            error: '대상 AI 대화가 삭제된 위임은 종료 사유를 「실행 또는 상위 대화가 삭제됨」으로 선택하세요.' })
          if (releasePreserved && body.confirmPreserveWorkspaceResult !== true) return sendJson(response, 400, {
            error: '미통합 결과와 부분 후보를 보존하고 작업공간만 반환할지 명시적으로 확인해야 합니다.' })
          if (releasePreserved && [...aiDelegations.values()].some(other => other.id !== id
            && other.workspaceLease?.leaseId === delegation.workspaceLease.leaseId && !aiDelegationIsTerminal(other))) {
            return sendJson(response, 409, { error: '같은 lease를 사용 중인 다른 위임이 있어 반환할 수 없습니다.' })
          }
          // 기록된 삭제 근거만으로 반환하지 않는다. 종료 직전에 Aion 보관 상태로 다시 확인한다.
          if (targetDeletedRelease) {
            let deleted = false
            try { deleted = await aiDelegationTargetConversationDeleted(delegation) } catch (error) {
              throwIfRuntimeStopping(error, runtimeLifecycle.signal)
            }
            if (!deleted) return sendJson(response, 409, {
              error: '대상 AI 대화의 삭제를 다시 확인하지 못해 위임을 종료하지 않았습니다. 대화가 남아 있다면 한도가 풀린 뒤 기존 작업을 재개하세요.',
              reasonCode: 'AI_DELEGATION_TARGET_CONVERSATION_NOT_CONFIRMED_DELETED' })
          }
          await ensureAiDelegationTerminalResolutionIdle(delegation, {
            completedIntegration: targetDeletedRelease ? false : quarantinedRelease ? delegation.childStatus === 'completed' : releasePreserved })
          // 실패 뒤 사용자가 같은 대화에서 직접 이어 간 실행은 실행 영수증에 없다. 대화가 실행 중이면 작업공간을 반환하지 않는다.
          if (quarantinedRelease) await ensureAiDelegationTargetConversationIdle(delegation)
          let workspaceResult = delegation.workspaceResult
          if (releasePreserved) {
            try {
              const scope = { mapId: delegation.mapId, cardId: delegation.targetCardId, conversationId: delegation.targetConversationId, userId: user.id }
              workspaceResult = targetDeletedRelease
                ? await releaseDeletedTargetWorkspace(delegation, scope, note)
                : quarantinedRelease
                ? await workspacePoolManager.releasePreservedQuarantinedResult(delegation.workspaceLease.leaseId, scope, { reason: note })
                : await workspacePoolManager.releasePreservedIntegrationFailure(delegation.workspaceLease.leaseId, scope,
                  { reason: note, trackedEolRecovery: body.trackedEolRecovery })
            } catch (error) {
              const reasonCode = typeof error.reasonCode === 'string' ? error.reasonCode
                : typeof error.code === 'string' ? error.code : 'INTEGRATION_RECOVERY_UNSAFE'
              return sendJson(response, 409, { error: error.message, message: error.message, reasonCode })
            }
            // 반환은 이미 풀 상태 파일에 저장됐다. 작업공간 Git 검증에 쓴 시간 때문에 뒤따르는 위임 종료 저장이
            // 기한 초과로 취소되지 않도록 남은 저장 기한을 새로 준다. 요청이 끊겨도 주기 대사가 종료를 마무리한다.
            const budget = currentStorageBudget()
            if (budget) budget.deadlineAt = Math.max(budget.deadlineAt, Date.now() + 30_000)
          }
          const closedAt = new Date().toISOString()
          const updated = await updateAiDelegation(id, {
            state: 'closed', closedAt, closedByUserId: user.id,
            closureSourceState: delegation.state, closureReason: reason, closureNote: note,
            reportApprovalRequired: false, reportCancelledAt: closedAt,
            ...(releasePreserved ? { workspaceResult, workspaceReleasedAt: closedAt } : {}),
          })
          return sendJson(response, 200, {
            delegation: delegationPublicView(updated), childExecutionRequested: false,
            resultReported: false, cardChanged: false, workspaceChanged: releasePreserved,
          })
        }
        if (supersede) {
          if (body.confirmSupersededByCompletedDelegation !== true) return sendJson(response, 400, { error: '완료된 후속 위임으로 기존 미종료 위임을 종료할지 확인해야 합니다.' })
          const replacementId = String(body.replacementDelegationId ?? '').trim()
          const replacement = aiDelegations.get(replacementId)
          if (!aiDelegationCanBeSupersededBy(delegation, replacement)) {
            return sendJson(response, 409, { error: '같은 상위 카드와 대상 카드에서 나중에 성공한 위임이며, 기존 실행이 결과 보고 실패·변경 없는 한도 중단·실행 전 무변경 DB 접수 실패인 경우에만 후속 위임으로 종료할 수 있습니다.' })
          }
          await ensureAiDelegationTerminalResolutionIdle(delegation)
          const supersededAt = new Date().toISOString()
          const updated = await updateAiDelegation(id, {
            state: 'superseded', supersededByDelegationId: replacement.id,
            supersededAt, supersededByUserId: user.id,
            supersessionReason: '같은 카드의 후속 위임이 작업과 결과 전달을 완료했습니다.',
          })
          return sendJson(response, 200, {
            delegation: delegationPublicView(updated), replacement: delegationPublicView(replacement),
            childExecutionRequested: false, cardChanged: false,
          })
        }
        if (finalizeCoordination) {
          if (body.confirmPendingWorkPreserved !== true) return sendJson(response, 400, { error: '미완료 하위 업무와 카드의 상태·진행률·외부 대기를 그대로 보존할지 확인해야 합니다.' })
          if (!canFinalizeDocumentCoordination(delegation)) {
            return sendJson(response, 409, { error: '완료 관측 또는 보존 결과가 있는 문서 조정 전용 위임만 조정 실행을 종료할 수 있습니다.' })
          }
          // waiting-document-work는 해당 child operation의 completed 응답을 관측한 뒤에만 저장된다.
          // AionCore가 재시작되어 operation을 잃어도 이 내구 상태와 사용자 확인으로 복구할 수 있다.
          const supersededDelegations = []
          for (const pending of pendingDocumentCoordinationDelegations(delegation)) {
            const replacement = completedAiDelegationReplacement(pending, aiDelegations.values())
            if (!replacement) continue
            const supersededAt = new Date().toISOString()
            await updateAiDelegation(pending.id, {
              state: 'superseded', supersededByDelegationId: replacement.id,
              supersededAt, supersededByUserId: user.id,
              supersessionReason: '문서 조정 종료 시 같은 카드의 완료된 후속 위임을 확인했습니다.',
            })
            supersededDelegations.push({ delegationId: pending.id, replacementDelegationId: replacement.id })
          }
          const pendingDelegationIds = pendingDocumentCoordinationDelegations(delegation).map((item) => item.id)
          const captured = await captureAiDelegationChildResult(delegation)
          const finalizedAt = new Date().toISOString()
          const updated = await updateAiDelegation(id, {
            state: 'waiting-parent', childStatus: 'completed', childError: null,
            childCompletedAt: captured.childCompletedAt ?? finalizedAt,
            parentDispatchState: null, parentError: null, completedAt: null,
            reportApprovalRequired: false,
            coordinationFinalizedAt: finalizedAt,
            coordinationFinalizedBy: user.id,
            coordinationFinalizationSourceState: delegation.state,
            coordinationPendingDelegationIds: pendingDelegationIds,
            coordinationSupersededDelegations: supersededDelegations,
          })
          return sendJson(response, 202, {
            delegation: delegationPublicView(updated), childExecutionRequested: false,
            pendingWorkPreserved: true, supersededDelegations,
            preserved: {
              mapVersion: validated.map.version,
              targetCardStatus: validated.target.data?.status ?? null,
              targetCardProgress: validated.target.data?.progress ?? null,
              waitingItemCount: Array.isArray(validated.target.data?.waitingItems) ? validated.target.data.waitingItems.length : 0,
              pendingDelegationIds,
            },
          })
        }
        if (delegation.state !== 'parent-wake-failed' || !aiDelegationSucceeded(delegation)) return sendJson(response, 409, { error: '실제 작업 완료가 확인된 보고 대기 위임만 결과를 재전달할 수 있습니다.' })
        if (delegation.wakeOperationId) {
          let previous
          try { previous = await fetchAionUiOn(delegationParentMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.wakeOperationId)}`) }
          catch (error) {
            throwIfRuntimeStopping(error, runtimeLifecycle.signal)
            if (error?.status !== 404) throw error
          }
          if (previous?.conversationId && previous.conversationId !== delegation.parentConversationId) return sendJson(response, 409, { error: '기존 결과 전달 대화가 일치하지 않습니다.' })
          if (previous?.state === 'completed') return sendJson(response, 200, { delegation: delegationPublicView(await refreshSuspendedAiDelegation(delegation)), repeated: true })
          if (['starting', 'running', 'waiting_resource', 'waiting_resume'].includes(previous?.state)) {
            const updated = await updateAiDelegation(id, { state: 'waking-parent', parentDispatchState: previous.state, parentTurnId: previous.turnId ?? delegation.parentTurnId, parentError: null })
            return sendJson(response, 202, { delegation: delegationPublicView(updated), repeated: true, childExecutionRequested: false })
          }
          if (previous && !['failed', 'recovery_required'].includes(previous.state)) return sendJson(response, 409, { error: '기존 결과 전달의 종료 상태를 확인하지 못했습니다. 새 전달은 만들지 않았습니다.' })
        }
        const updated = await updateAiDelegation(id, {
          state: 'waiting-parent', parentDispatchState: null, parentError: null, completedAt: null,
          reportApprovalRequired: false,
          attemptHistory: aiDelegationAttemptHistory(delegation, '사용자 요청에 따른 결과 재전달'),
          reportRetryRequestedAt: new Date().toISOString(), reportRetryRequestedBy: user.id,
          reportReceipt: null, reportWaitReason: null,
          reportPayloadHash: null, reportResultAvailability: null, reportResultHash: null,
          reportResultTurnId: null, reportPreparedAt: null,
          parentWakeRetry: null, parentRuntimeObservation: null,
        })
        return sendJson(response, 202, { delegation: delegationPublicView(updated), childExecutionRequested: false })
      }
    }
    const groupRoute = url.pathname.match(/^\/api\/groups\/([^/]+)(\/documents)?$/)
    if (groupRoute) {
      const user = requireUser(request, response)
      if (!user) return
      const groupId = decodeURIComponent(groupRoute[1])
      // view=summary는 AI용 요약이다. 생략하면 화면이 쓰는 기존 전체 응답을 그대로 반환한다.
      const groupView = (context) => url.searchParams.get('view') === 'summary'
        ? summarizeGroupContext(context, { mapId: url.searchParams.get('mapId') ?? '' }) : context
      if (request.method === 'GET' && !groupRoute[2]) return sendJson(response, 200, groupView(await groupProjects.context(groupId, url.searchParams.get('mapId') ?? '')))
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 그룹 개발 정보를 변경할 수 있습니다.' })
      if ((request.method === 'PATCH' && !groupRoute[2]) || (request.method === 'POST' && groupRoute[2])) {
        const body = await readJsonBody(request)
        const result = groupRoute[2]
          ? { map: await groupProjects.createDocument(groupId, body, user) }
          : groupView(await groupProjects.update(groupId, body, user))
        broadcastEvent({ type: 'map-changed', mapId: null, action: 'layout', sourceClientId: requestClientId(request), updatedAt: new Date().toISOString(), updatedBy: publicUser(user) })
        return sendJson(response, groupRoute[2] ? 201 : 200, result)
      }
      return sendJson(response, 405, { error: '지원하지 않는 그룹 요청입니다.' })
    }
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(response, 200, {
        status: 'ok',
        cardMoveProtocolVersion: 2,
        publicBaseUrl,
        aionUiWebBaseUrl,
        aionUiWebConfigured: Boolean(configuredAionUiWebBaseUrl),
      })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/aionui/conversation-display/resolve') {
      if (!hasValidIntegrationBearer(request)) {
        return sendJson(response, 401, { error: '올바른 MindNProgress 연동 토큰이 필요합니다.' })
      }
      const scope = integrationRequestScope(request)
      if (!validAiConversationId(scope.conversationId)) {
        return sendJson(response, 400, {
          error: '현재 AionUi 대화 ID를 확인할 수 없습니다.',
          code: 'AI_CONVERSATION_DISPLAY_ID_REQUIRED',
        })
      }
      return sendJson(response, 200, await resolveAiConversationDisplay(scope.conversationId))
    }

    if (request.method === 'POST' && url.pathname === SESSION_MESSAGE_RELAY_PATH) {
      if (!hasValidIntegrationBearer(request)) {
        return sendJson(response, 401, { error: '올바른 MindNProgress 연동 토큰이 필요합니다.' })
      }
      const normalized = normalizeSessionMessageRelayRequest(await readJsonBody(request))
      if (!normalized.ok) return sendJson(response, normalized.status, normalized.body)
      const scope = integrationRequestScope(request)
      const from = normalized.value.fromConversationId
      const fromOwners = ownersOfConversation(from)
      const toOwners = ownersOfConversation(normalized.value.to)
      const runner = runnerMcpAccess.kind === 'authorized'
      // 파일 토큰 클라이언트는 대화·편집자 헤더를 보내지 않는다. 양쪽 미상은 초기 호환 계정에만 한정한다.
      const sender = runner ? runnerMcpAccess.owner : users.find((user) => user.id === (fromOwners[0] || toOwners[0] || 'user-editor'))
      const wrongConversationHeader = (runner || scope.conversationId) && scope.conversationId !== from
      const wrongMainSource = !runner && (!aiConversationOrigins.has(from) || conversationHomeMachineId(from) !== machineRegistry.mainMachineId)
      if (wrongConversationHeader || wrongMainSource
        || scope.editorId && scope.editorId !== sender?.id
        || !conversationAccessibleByUser(sender, from) || !conversationAccessibleByUser(sender, normalized.value.to)) {
        return sendJson(response, 403, { code: 'AI_SESSION_MESSAGE_OWNER_DENIED', error: '인증된 발신 대화와 같은 시작자의 대화에만 메시지를 전달할 수 있습니다.' })
      }
      // 서브 머신 AionCore는 Runner 중계로 들어오므로 검증된 Runner 머신이 보낸 머신이다.
      const result = await relaySessionMessage({
        request: normalized.value,
        sourceMachineId: runner ? runnerMcpAccess.machineId : machineRegistry.mainMachineId,
        listMachines: () => sessionMessageRelayMachines().filter((machine) => machineAccessibleByUser(sender, machine.machineId)
          && [conversationHomeMachineId(from), conversationHomeMachineId(normalized.value.to)].includes(machine.machineId)),
        homeMachineIdOf: (conversationId) => aiConversationOrigins.get(conversationId)?.homeMachineId ?? null,
        callMachine: fetchAionUiOn,
        createConversationUrl: (machineId, id) => createAionUiConversationWebUrl(aionUiWebBaseUrlForMachine(machineId), id),
      })
      return sendJson(response, result.status, result.body)
    }

    const aionUiMindNProgressConversationRoute = url.pathname.match(/^\/api\/integrations\/aionui\/conversations\/([^/]+)\/mindnprogress(\/select)?$/)
    if (aionUiMindNProgressConversationRoute && (request.method === 'GET' || request.method === 'POST')) {
      if (!hasValidIntegrationBearer(request)) {
        return sendJson(response, 401, { error: '올바른 MindNProgress 연동 토큰이 필요합니다.' })
      }
      const conversationId = decodeURIComponent(aionUiMindNProgressConversationRoute[1])
      if (!validAiConversationId(conversationId)) {
        return sendJson(response, 400, {
          error: '확인할 AionUi 대화 ID가 올바르지 않습니다.',
          code: 'MNP_AI_CONVERSATION_ID_INVALID',
        })
      }
      const selectionRequested = Boolean(aionUiMindNProgressConversationRoute[2])
      if ((request.method === 'POST') !== selectionRequested) {
        return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      }
      const navigation = await resolveAiConversationNavigation(conversationId)
      const target = navigation?.target ?? null
      const selectionIdentity = aiConversationSelectionIdentity(request, navigation?.recordedStartedBy)
      if (selectionIdentity.accountMismatch) {
        return sendJson(response, 403, {
          error: '요청에 포함된 MindNProgress 계정이 대화 연결 기록의 계정과 일치하지 않습니다.',
          code: 'MNP_SELECTION_ACCOUNT_MISMATCH',
        })
      }
      if (selectionIdentity.invalidForwardedAddress) {
        return sendJson(response, 400, {
          error: 'AionUi 사용 디바이스의 접속 주소가 올바르지 않습니다.',
          code: 'MNP_SELECTION_DEVICE_ADDRESS_INVALID',
        })
      }
      if (!selectionIdentity.deviceKey) {
        return sendJson(response, 400, {
          error: 'AionUi와 MindNProgress가 같은 디바이스인지 확인할 수 없습니다.',
          code: 'MNP_SELECTION_DEVICE_REQUIRED',
        })
      }
      if (!selectionRequested) {
        const localViewCount = localEventClientCount()
        const matchingViewCount = matchingAiConversationSelectionClientCount(selectionIdentity)
        return sendJson(response, 200, {
          conversationId,
          exists: Boolean(target),
          target,
          selectionAvailable: Boolean(target) && matchingViewCount > 0,
          matchingViewCount,
          localSelectionAvailable: Boolean(target) && localViewCount > 0,
          localViewCount,
          message: target
            ? 'MindNProgress에 연결된 대화입니다.'
            : 'MindNProgress 카드에 연결된 대화를 찾을 수 없습니다.',
        })
      }
      if (!target) {
        return sendJson(response, 404, {
          error: 'MindNProgress 카드에 연결된 대화를 찾을 수 없습니다.',
          code: 'MNP_AI_CONVERSATION_NOT_FOUND',
        })
      }
      if (!selectionIdentity.editorId) {
        return sendJson(response, 400, {
          error: '대화 연결 기록에서 MindNProgress 계정을 확인할 수 없습니다.',
          code: 'MNP_SELECTION_ACCOUNT_REQUIRED',
        })
      }
      if (!selectionIdentity.account) {
        return sendJson(response, 403, {
          error: '선택을 요청한 MindNProgress 계정을 사용할 수 없거나 편집 권한이 없습니다.',
          code: 'MNP_SELECTION_ACCOUNT_UNAVAILABLE',
        })
      }
      const requestedAt = new Date().toISOString()
      const deliveredClientCount = broadcastEvent({
        type: 'ai-conversation-selection-requested',
        conversationId,
        mapId: target.mapId,
        cardId: target.cardId,
        requestedAt,
      }, (client) => (
        client.user.id === selectionIdentity.account.id
        && client.selectionDeviceKey === selectionIdentity.deviceKey
      ))
      if (deliveredClientCount === 0) {
        return sendJson(response, 409, {
          error: '같은 계정과 디바이스로 열린 MindNProgress 화면이 연결되어 있지 않습니다.',
          code: 'MNP_MATCHING_VIEW_NOT_CONNECTED',
          conversationId,
          target,
        })
      }
      return sendJson(response, 200, {
        selected: true,
        conversationId,
        target,
        deliveredClientCount,
        requestedAt,
        message: '같은 계정과 디바이스의 MindNProgress 화면에서 문서와 카드를 선택했습니다.',
      })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/aionui/conversation-attribution/resolve') {
      if (!hasValidIntegrationBearer(request)) {
        return sendJson(response, 401, { error: '올바른 MindNProgress 연동 토큰이 필요합니다.' })
      }
      const scope = integrationRequestScope(request)
      if (!validAiConversationId(scope.conversationId)) {
        return sendJson(response, 400, {
          error: '현재 AionUi 대화 ID를 확인할 수 없습니다.',
          code: 'AI_ATTRIBUTION_CONVERSATION_REQUIRED',
        })
      }
      if (Boolean(scope.mapId) !== Boolean(scope.cardId)) {
        return sendJson(response, 400, {
          error: 'AI 작성자 귀속 범위를 지정하려면 문서와 카드 ID를 함께 보내야 합니다.',
          code: 'AI_ATTRIBUTION_SCOPE_REQUIRED',
        })
      }
      if (scope.mapId) {
        if (!isValidMapId(scope.mapId)) {
          return sendJson(response, 400, {
            error: 'AI 작성자 귀속을 확인할 문서 ID가 올바르지 않습니다.',
            code: 'AI_ATTRIBUTION_SCOPE_REQUIRED',
          })
        }
        const map = await readMap(scope.mapId)
        if (!map || map.trashedAt || !map.nodes.some((node) => node.id === scope.cardId)) {
          return sendJson(response, 404, {
            error: 'AI 작성자 귀속을 확인할 문서 또는 카드를 찾을 수 없습니다.',
            code: 'AI_ATTRIBUTION_SCOPE_NOT_FOUND',
          })
        }
      }
      const editor = scope.editorId
        ? users.find((candidate) => candidate.id === scope.editorId && candidate.active !== false && canEdit(candidate))
        : null
      if (scope.editorId && !editor) {
        return sendJson(response, 403, {
          error: 'AI 작성자 귀속에 지정된 편집자 계정을 사용할 수 없습니다.',
          code: 'AI_ATTRIBUTION_EDITOR_NOT_FOUND',
        })
      }

      try {
        const existing = resolveScopedAttribution(
          scope,
          [...aiAttributions.values()],
          aiConversationAttributions,
        ).attribution
        const attribution = existing ?? await resolveConversationAttribution(
          scope.mapId,
          scope.cardId,
          scope.conversationId,
          editor?.id ?? null,
          null,
          { inferStartedBy: false },
        )
        const attributionToken = randomBytes(32).toString('base64url')
        const now = Date.now()
        const expiresAt = now + aiAttributionDurationMs
        aiAttributions.set(sessionTokenKey(attributionToken), {
          ...attribution,
          createdAt: now,
          expiresAt,
        })
        await persistAiAttributions()
        console.log('[AI attribution]', JSON.stringify({
          source: existing ? 'conversation-preflight-existing' : 'conversation-preflight',
          mapId: scope.mapId,
          cardId: scope.cardId,
          editorId: editor?.id ?? null,
          conversationId: scope.conversationId,
          actorId: editor?.id ?? integrationUser.id,
          authorName: attribution.authorName,
          tokenHashPrefix: sessionTokenKey(attributionToken).slice(0, 12),
        }))
        return sendJson(response, 201, {
          attributionToken,
          authorName: attribution.authorName,
          editorId: editor?.id ?? null,
          conversationId: scope.conversationId,
          expiresAt,
        })
      } catch (error) {
        console.warn('[AionUi conversation attribution preflight]', JSON.stringify({
          mapId: scope.mapId,
          cardId: scope.cardId,
          editorId: scope.editorId || null,
          conversationId: scope.conversationId,
          error: error?.message ?? String(error),
        }))
        return sendJson(response, 503, {
          error: 'AionUi에서 현재 대화의 AI 종류와 모델을 확인하지 못했습니다.',
          code: 'AI_ATTRIBUTION_UNRESOLVED',
        })
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await readJsonBody(request)
      const user = users.find((candidate) => candidate.email.toLowerCase() === String(body.email ?? '').toLowerCase())
      const suppliedHash = user ? hashPassword(String(body.password ?? ''), user.salt) : hashPassword(String(body.password ?? ''), 'invalid-user')
      if (!user || user.active === false || isPublicViewer(user) || !timingSafeEqual(user.passwordHash, suppliedHash)) {
        return sendJson(response, 401, { error: '이메일 또는 비밀번호가 올바르지 않습니다.' })
      }

      const token = randomBytes(32).toString('base64url')
      const rememberMe = body.rememberMe === true
      const durationMs = rememberMe ? rememberedSessionDurationMs : sessionDurationMs
      const expiresAt = Date.now() + durationMs
      sessions.set(sessionTokenKey(token), { userId: user.id, expiresAt, persistent: rememberMe })
      if (rememberMe) await persistSessions()
      user.lastLoginAt = new Date().toISOString()
      user.updatedAt = user.updatedAt ?? user.lastLoginAt
      await persistUsers()
      return sendJson(response, 200, { user: publicUser(user), rememberMe, expiresAt }, {
        'Set-Cookie': [
          `mnp_session=${token}`,
          'Path=/',
          'HttpOnly',
          'SameSite=Strict',
          ...(rememberMe ? [`Max-Age=${rememberedSessionDurationMs / 1000}`] : []),
        ].join('; '),
      })
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/viewer-access') {
      const viewer = users.find((candidate) => candidate.id === 'user-public-viewer' && isPublicViewer(candidate) && candidate.active !== false)
      if (!viewer) return sendJson(response, 503, { error: '공개 뷰어 계정이 준비되지 않았습니다.' })
      const token = randomBytes(32).toString('base64url')
      sessions.set(sessionTokenKey(token), { userId: viewer.id, expiresAt: Date.now() + sessionDurationMs, persistent: false })
      return sendJson(response, 200, { user: publicUser(viewer) }, {
        'Set-Cookie': `mnp_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionDurationMs / 1000}`,
      })
    }

    if (request.method === 'GET' && url.pathname === '/api/auth/me') {
      const user = getCurrentUser(request)
      return sendJson(response, 200, { user: user ? publicUser(user) : null })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/dooray/task-preview') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 Dooray 업무를 추가할 수 있습니다.' })
      const body = await readJsonBody(request)
      try {
        const parsed = parseDoorayTaskUrl(body.url)
        const task = await fetchDoorayTaskPreview(parsed, await getDoorayApiConfig())
        return sendJson(response, 200, { task })
      } catch (error) {
        if (error instanceof DoorayTaskError) return sendJson(response, error.status, { error: error.message, code: error.code })
        throw error
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/dooray/wiki-preview') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 Dooray Wiki를 추가할 수 있습니다.' })
      const body = await readJsonBody(request)
      try {
        const parsed = parseDoorayWikiUrl(body.url)
        const wiki = await fetchDoorayWikiPreview(parsed, await getDoorayApiConfig())
        return sendJson(response, 200, { wiki })
      } catch (error) {
        if (error instanceof DoorayTaskError) return sendJson(response, error.status, { error: error.message, code: error.code })
        throw error
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/dooray/task-titles') {
      const user = requireUser(request, response)
      if (!user) return
      const body = await readJsonBody(request)
      if (!Array.isArray(body.urls) || body.urls.length === 0 || body.urls.length > doorayTaskTitleBatchLimit) {
        return sendJson(response, 400, { error: `Dooray 업무 URL은 한 번에 1~${doorayTaskTitleBatchLimit}개까지 조회할 수 있습니다.` })
      }

      let tasks
      try {
        const parsedTaskMap = new Map()
        body.urls.forEach((taskUrl) => {
          const parsed = parseDoorayTaskUrl(taskUrl)
          if (!parsedTaskMap.has(parsed.labelKey)) parsedTaskMap.set(parsed.labelKey, parsed)
        })
        const parsedTasks = [...parsedTaskMap.values()]
        const config = await getDoorayApiConfig()
        const taskRequests = new Map()
        const getTask = (parsed) => {
          if (!taskRequests.has(parsed.key)) taskRequests.set(parsed.key, resolveDoorayTaskPreview(parsed, config))
          return taskRequests.get(parsed.key)
        }
        tasks = (await Promise.all(parsedTasks.map(async (parsed) => {
          try {
            const task = await getTask(parsed)
            const comment = await resolveDoorayComment(parsed, task, config).catch(() => null)
            return {
              key: parsed.labelKey,
              url: parsed.url,
              title: task.subject,
              ...(parsed.commentId ? { comment: comment ?? { id: parsed.commentId, authorName: '' } } : {}),
            }
          } catch (error) {
            if (error instanceof DoorayTaskError) return null
            throw error
          }
        }))).filter(Boolean)
      } catch (error) {
        if (error instanceof DoorayTaskError) return sendJson(response, error.status, { error: error.message, code: error.code })
        throw error
      }
      return sendJson(response, 200, { tasks })
    }

    if (request.method === 'GET' && url.pathname === '/api/integrations/dooray/mentions') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: 'Dooray 업무 대응은 계정 사용자만 확인할 수 있습니다.' })
      const state = await readDoorayMentionState(user.id)
      return sendJson(response, 200, doorayMentionResponse(state, user.id))
    }

    const approvalConfirmationRoute = url.pathname.match(/^\/api\/integrations\/dooray\/response-approvals\/([a-zA-Z0-9_-]+)\/confirmation$/)
    if (approvalConfirmationRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 자신의 승인 연결을 확인할 수 있습니다.' })
      response.setHeader('Cache-Control', 'no-store')
      try { return sendJson(response, 200, await doorayResponses.approvalConfirmation(user.id, approvalConfirmationRoute[1], url.searchParams.get('revision'), url.searchParams.get('handoffId'))) }
      catch (error) { return sendJson(response, error.status ?? 503, { error: error.message }) }
    }

    const approvalLinkRepairRoute = url.pathname.match(/^\/api\/integrations\/dooray\/response-approvals\/([a-zA-Z0-9_-]+)\/repair-link$/)
    if (approvalLinkRepairRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 자신의 기존 승인 연결을 복구할 수 있습니다.' })
      const input = await readJsonBody(request)
      if (!input || typeof input.mapId !== 'string' || !isValidMapId(input.mapId) || typeof input.cardId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(input.conversationId ?? '')
        || !/^[a-f0-9]{64}$/.test(input.proposalRevision ?? '')
        || input.dryRun !== true && (!/^[a-f0-9]{64}$/.test(input.expectedStateSha256 ?? '') || !Number.isInteger(input.expectedMapVersion))) {
        return sendJson(response, 400, { error: '복구 대상과 확인한 원문 해시·문서 버전이 필요합니다.' })
      }
      const responseId = approvalLinkRepairRoute[1]
      const file = path.join(dataDirectory, '_dooray-responses', `${user.id}.json`)
      const backupFile = input.dryRun === true ? null : path.join(dataDirectory, '_dooray-approval-link-backups', user.id, `${responseId}-${input.expectedStateSha256}.json`)
      const protect = action => withResources([{ key: 'catalog', mode: 'read' }], () => withResources([
        `doc:${input.mapId}`, ...sharedAiStateFiles.map(resourceForFile), resourceForFile(file),
        ...(backupFile ? [resourceForFile(backupFile)] : []),
      ], action))
      const snapshot = async () => {
        if (!users.some(actor => actor.id === user.id && actor.active !== false && canEdit(actor))) throw storageRequestError('REQUEST_FORBIDDEN', 403)
        documentReconstruction.assertWritable(input.mapId)
        const raw = await readFile(file, 'utf8').catch(error => {
          if (error.code === 'ENOENT') throw Object.assign(new Error('기존 승인 기록을 찾을 수 없습니다.'), { status: 404 })
          throw error
        }), state = JSON.parse(raw)
        const job = state.jobs?.find(value => value.id === responseId)
        if (!job || job.userId !== user.id) throw Object.assign(new Error('기존 승인 기록을 찾을 수 없습니다.'), { status: 404 })
        if (job.route?.mapId !== input.mapId || job.route?.cardId !== input.cardId) throw storageResourceError('APPROVAL_ROUTE_CHANGED', '승인 대상이 복구 요청과 다릅니다.')
        const map = await readMap(input.mapId)
        const origin = structuredClone(aiConversationOrigins.get(input.conversationId))
        const attributions = [...aiAttributions].filter(([, value]) => value.conversationId === input.conversationId)
          .map(([tokenHash, value]) => ({ ...structuredClone(value), tokenHash }))
        return { raw, state, job, map, origin, attributions, sha256: createHash('sha256').update(raw).digest('hex') }
      }
      try {
        const before = await protect(snapshot)
        const homeMachineId = before.origin?.homeMachineId
        if (!homeMachineId || !machineAccessibleByUser(user, homeMachineId)) return sendJson(response, 403, { error: '기존 대화 머신의 접근 권한을 확인할 수 없습니다.' })
        const conversation = await fetchAionUiOn(homeMachineId, `/api/conversations/${encodeURIComponent(input.conversationId)}`, { strictJson: true })
        const messages = []
        let cursor = ''
        for (let page = 0; page < 20; page++) {
          const query = new URLSearchParams({ limit: '100', content_mode: 'full', ...(cursor ? { before: cursor } : {}) })
          const result = await fetchAionUiOn(homeMachineId, `/api/conversations/${encodeURIComponent(input.conversationId)}/messages?${query}`, { strictJson: true })
          if (!Array.isArray(result?.items)) throw new Error('APPROVAL_REQUEST_MESSAGES_UNAVAILABLE')
          messages.push(...result.items.map(message => ({ ...message, content: readAionUiMessageContent(message) })))
          if (!result.has_more_before) break
          if (!result.oldest_cursor || result.oldest_cursor === cursor || page === 19) throw new Error('APPROVAL_REQUEST_MESSAGES_INCOMPLETE')
          cursor = result.oldest_cursor
        }
        return await protect(async () => {
          const current = await snapshot()
          if (current.sha256 !== before.sha256 || current.map?.version !== before.map?.version
            || storageDigest([current.origin, current.attributions]) !== storageDigest([before.origin, before.attributions])) {
            throw storageResourceError('APPROVAL_REPAIR_CHANGED', '증거 확인 중 승인·카드·귀속이 변경되었습니다. 다시 조회하세요.')
          }
          const verified = verifiedDoorayApprovalLink({ ...current, userId: user.id, revision: input.proposalRevision,
            conversationId: input.conversationId, conversation, messages, mainMachineId: machineRegistry.mainMachineId })
          if (input.dryRun === true) return sendJson(response, 200, { ready: true, expectedStateSha256: current.sha256,
            expectedMapVersion: current.map.version, connection: verified.connection, evidence: verified.evidence })
          if (current.map.version !== input.expectedMapVersion || !current.job.approval.conversation && current.sha256 !== input.expectedStateSha256) {
            throw storageResourceError('APPROVAL_REPAIR_CHANGED', '복구 준비 후 원문 해시 또는 문서 버전이 변경되었습니다.')
          }
          if (current.job.approval.conversation) return sendJson(response, 200, { repaired: true, replayed: true, conversationId: input.conversationId })
          let reply
          await storageChanges.run(async change => {
            await storageChanges.stage(backupFile, current.raw)
            current.job.approval.conversation = verified.connection
            await writeStoredRecord(file, current.state)
            sendJson(response, 200, { repaired: true, replayed: false, conversationId: input.conversationId,
              backup: path.relative(dataDirectory, backupFile).replaceAll('\\', '/'), evidence: verified.evidence })
            reply = () => change.response?.()
          })
          if (!response.headersSent && !response.destroyed) reply?.()
        })
      } catch (error) {
        return sendJson(response, error.status ?? 503, { error: error.status ? error.message : '복구 증거 조회 또는 저장을 완료하지 못했습니다.',
          ...(error.code ? { code: error.code } : {}), ...(error.outcome ? { outcome: error.outcome } : {}) })
      }
    }

    const doorayApprovalContextRoute = url.pathname.match(/^\/api\/integrations\/dooray\/response-approvals\/([a-zA-Z0-9_-]+)$/)
    if (doorayApprovalContextRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 승인 기록을 확인할 수 있습니다.' })
      try {
        const result = await doorayResponses.approvalContext(user.id, doorayApprovalContextRoute[1], url.searchParams.get('revision'), {
          execution: url.searchParams.get('execution') === '1', conversationId: url.searchParams.get('conversationId'),
          handoffId: url.searchParams.get('handoffId'),
        })
        return sendJson(response, 200, result)
      } catch (error) { return sendJson(response, error.status ?? 500, { error: error.message }) }
    }

    if (url.pathname === '/api/integrations/dooray/mentions/response-settings') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user) || isPublicViewer(user)) return sendJson(response, 403, { error: '편집자만 제안 AI를 설정할 수 있습니다.' })
      try {
        if (request.method === 'GET') return sendJson(response, 200, { userId: user.id, settings: doorayResponses.settings(user) })
        if (request.method === 'PUT') {
          const body = await readJsonBody(request)
          if (!body || typeof body !== 'object' || Array.isArray(body)
            || Object.keys(body).some((key) => !['expectedUserId', 'settings', 'onlyIfUnset'].includes(key))
            || (body.onlyIfUnset != null && typeof body.onlyIfUnset !== 'boolean')) return sendJson(response, 400, { error: '제안 AI 설정 요청의 형식을 확인해 주세요.' })
          if (body.expectedUserId !== user.id) return sendJson(response, 409, { error: '로그인 계정이 변경되었습니다. 다시 열어 설정해 주세요.' })
          const settings = await doorayResponses.saveSettings(user, body.settings, { onlyIfUnset: body.onlyIfUnset === true })
          return sendJson(response, 200, { userId: user.id, settings })
        }
        return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      } catch (error) { return sendJson(response, error.status ?? 502, { error: error.message ?? '제안 AI 설정을 저장하지 못했습니다.' }) }
    }

    const doorayResponseRoute = url.pathname.match(/^\/api\/integrations\/dooray\/mentions\/responses(?:\/([a-zA-Z0-9_-]+)\/(retry|refine|complete|handoff|execution-handoff|approve|recover-result))?$/)
    if (doorayResponseRoute) {
      // 복구는 기존 완료 답변의 재검증만 허용한다. 실행·승인 API의 로그인 조건은 그대로 유지한다.
      const user = doorayResponseRoute[2] === 'recover-result' ? requireUser(request, response) : requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user) || isPublicViewer(user)) return sendJson(response, 403, { error: '편집자만 AI 대응을 요청할 수 있습니다.' })
      try {
        if (doorayResponseRoute[2] === 'execution-handoff') {
          if (request.method === 'GET') return sendJson(response, 200, await doorayResponses.executionHandoffOptions(user.id, doorayResponseRoute[1], url.searchParams.get('mapId')))
          if (request.method === 'POST') return sendJson(response, 200, await doorayResponses.prepareExecutionHandoff(user.id, doorayResponseRoute[1], await readJsonBody(request)))
          return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
        }
        if (doorayResponseRoute[2] === 'handoff') {
          if (request.method === 'GET') return sendJson(response, 200, await doorayResponses.handoffOptions(user.id, doorayResponseRoute[1]))
          if (request.method === 'POST') {
            const body = await readJsonBody(request)
            return sendJson(response, 202, await doorayResponses.handoff(user.id, doorayResponseRoute[1], body.conversationId,
              { requestKey: body.requestKey, newConversation: body.newConversation === true }))
          }
          return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
        }
        if (request.method === 'GET' && !doorayResponseRoute[1]) {
          return sendJson(response, 200, { jobs: await doorayResponses.list(user.id) })
        }
        if (request.method === 'POST' && doorayResponseRoute[1]) {
          if (doorayResponseRoute[2] === 'recover-result') {
            const body = await readJsonBody(request)
            return sendJson(response, 200, { job: await doorayResponses.recoverResult(user.id, doorayResponseRoute[1], body.expectedUpdatedAt) })
          }
          if (doorayResponseRoute[2] === 'approve') {
            const body = await readJsonBody(request)
            return sendJson(response, 200, { job: await doorayResponses.approve(user.id, doorayResponseRoute[1], body.proposalRevision) })
          }
          if (doorayResponseRoute[2] === 'complete') return sendJson(response, 200, { job: await doorayResponses.complete(user.id, doorayResponseRoute[1]) })
          if (doorayResponseRoute[2] === 'refine') {
            const body = await readJsonBody(request)
            return sendJson(response, 202, { job: await doorayResponses.refine(user.id, doorayResponseRoute[1], body.hint) })
          }
          await doorayResponses.retry(user.id, doorayResponseRoute[1])
          return sendJson(response, 202, { jobs: await doorayResponses.list(user.id) })
        }
        if (request.method === 'POST' && !doorayResponseRoute[1]) {
          const body = await readJsonBody(request)
          const state = await readDoorayMentionState(user.id)
          const item = state.items.find((entry) => entry.key === body.itemKey)
          if (!item) return sendJson(response, 404, { error: '수집 결과에 없는 참조입니다. 다시 수집해 주세요.' })
          return sendJson(response, 202, await doorayResponses.start(user, item, body.settings ?? {}))
        }
        return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      } catch (error) {
        return sendJson(response, error.status ?? 502, { error: error.message ?? 'AI 대응 요청에 실패했습니다.' })
      }
    }

    if (url.pathname === '/api/integrations/dooray/mentions/projects') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: 'Dooray 업무 대응은 계정 사용자만 확인할 수 있습니다.' })

      if (request.method === 'GET') {
        try {
          const result = await listDoorayMentionProjects(await getDoorayApiConfig())
          const availableIds = new Set(result.projects.map((project) => project.id))
          let state = await readDoorayMentionState(user.id)
          const selectedProjectIds = state.selectedProjectIds.filter((id) => availableIds.has(id))
          // 프로젝트에서 제외되면 계정에 저장된 선택에서도 제거한다. 새로 초대된 프로젝트는
          // 목록에만 나타나고 사용자가 직접 고르기 전까지 선택하지 않는다.
          if (selectedProjectIds.length !== state.selectedProjectIds.length) {
            state = await updateDoorayMentionState(user.id, (latestState) => ({
              ...latestState,
              selectedProjectIds: latestState.selectedProjectIds.filter((id) => availableIds.has(id)),
            }))
          }
          return sendJson(response, 200, {
            projects: result.projects,
            selectedProjectIds: state.selectedProjectIds,
            maxSelectedProjects: doorayMentionProjectLimit,
          })
        } catch (error) {
          if (error instanceof DoorayTaskError) return sendJson(response, error.status, { error: error.message, code: error.code })
          throw error
        }
      }

      if (request.method === 'PUT') {
        const body = await readJsonBody(request)
        if (!Array.isArray(body.projectIds)) {
          return sendJson(response, 400, { error: '저장할 프로젝트 목록을 지정해 주세요.' })
        }
        const selectedProjectIds = [...new Set(
          body.projectIds.map((value) => String(value ?? '').trim().slice(0, 120)).filter(Boolean),
        )].slice(0, doorayMentionProjectLimit)
        await updateDoorayMentionState(user.id, (state) => ({ ...state, selectedProjectIds }))
        return sendJson(response, 200, { selectedProjectIds })
      }

      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    if (request.method === 'PUT' && url.pathname === '/api/integrations/dooray/mentions/preferences') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: 'Dooray 업무 대응은 계정 사용자만 확인할 수 있습니다.' })
      const preferences = normalizeDoorayMentionPreferences(await readJsonBody(request))
      if (!preferences) return sendJson(response, 400, { error: '저장할 조회 조건이 올바르지 않습니다.' })
      await updateDoorayMentionState(user.id, (state) => ({ ...state, preferences }))
      return sendJson(response, 200, { preferences })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/dooray/mentions/scan') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: 'Dooray 업무 대응은 계정 사용자만 확인할 수 있습니다.' })
      if (doorayMentionScanState(user.id).status === 'running') {
        return sendJson(response, 409, { error: '이미 수집이 진행 중입니다.', code: 'SCAN_RUNNING' })
      }
      const body = await readJsonBody(request)
      const storedState = await readDoorayMentionState(user.id)
      const requestedProjectIds = Array.isArray(body.projectIds)
        ? body.projectIds
        : Array.isArray(body.projectCodes) ? body.projectCodes : storedState.selectedProjectIds
      const projectIds = [...new Set(
        requestedProjectIds.map((value) => String(value ?? '').trim()).filter(Boolean),
      )].slice(0, doorayMentionProjectLimit)
      if (projectIds.length === 0) {
        return sendJson(response, 400, {
          error: '탐색할 프로젝트를 하나 이상 선택해 주세요.',
          code: 'PROJECT_SELECTION_REQUIRED',
        })
      }
      let range
      try {
        range = normalizeDoorayMentionRange({ since: body.since, until: body.until })
        const config = await getDoorayApiConfig()
        if (!config.apiKey) {
          throw new DoorayTaskError('CONFIG_UNAVAILABLE', 'Dooray API 키가 설정되어 있지 않습니다.', 503)
        }
      } catch (error) {
        if (error instanceof DoorayTaskError) return sendJson(response, error.status, { error: error.message, code: error.code })
        throw error
      }
      const includeAssigned = body.includeAssigned !== false
      const options = {
        since: range.since,
        until: range.until,
        projectIds,
        includeBody: body.includeBody !== false,
        includeComments: body.includeComments !== false,
        includeAssigned,
        // 이전 클라이언트는 담당과 참조를 includeAssigned 하나로 보냈다.
        includeCc: body.includeCc === undefined ? includeAssigned : body.includeCc !== false,
      }
      const scan = updateDoorayMentionScan(user.id, {
        status: 'running',
        phase: 'me',
        done: 0,
        total: 0,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        error: null,
      })
      // 수집은 수 분이 걸릴 수 있어 응답을 붙잡지 않고 진행 상황은 조회 API로 노출한다.
      void trackStorageBackground(() => runDoorayMentionScan(user.id, options))
      return sendJson(response, 202, { scan, ...options })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/dooray/mentions/acknowledgements') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: 'Dooray 업무 대응은 계정 사용자만 확인할 수 있습니다.' })
      const body = await readJsonBody(request)
      const keys = Array.isArray(body.keys)
        ? [...new Set(body.keys.map((value) => String(value ?? '').trim()).filter(Boolean))]
        : []
      if (keys.length === 0) return sendJson(response, 400, { error: '확인할 항목을 지정해 주세요.' })
      let nextState
      try {
        nextState = await updateDoorayMentionState(user.id, (state) => {
          const known = new Set(state.items.map((item) => item.key))
          const unknown = keys.filter((key) => !known.has(key))
          if (unknown.length > 0) {
            throw new DoorayTaskError('MENTION_NOT_FOUND', '수집 결과에 없는 항목입니다.', 404)
          }
          const acknowledgements = { ...state.acknowledgements }
          const acknowledgedAt = new Date().toISOString()
          for (const key of keys) {
            if (body.acknowledged === false) delete acknowledgements[key]
            else acknowledgements[key] = { acknowledgedAt }
          }
          return { ...state, acknowledgements }
        })
      } catch (error) {
        if (error instanceof DoorayTaskError) {
          return sendJson(response, error.status, { error: error.message, code: error.code })
        }
        throw error
      }
      return sendJson(response, 200, doorayMentionResponse(nextState, user.id))
    }

    if (request.method === 'GET' && url.pathname === '/api/integrations/aionui/subscription-usage') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 구독 사용량을 확인할 수 있습니다.' })
      const usage = await readAionUiSubscriptionUsage(aionUiSubscriptionUsageFile, {
        readText: (filePath) => readFile(filePath, 'utf8'),
        staleAfterMs: aionUiSubscriptionUsageStaleAfterMs,
      })
      return sendJson(response, 200, { usage })
    }

    if (request.method === 'GET' && url.pathname === '/api/users') {
      const user = requireUser(request, response)
      if (!user) return
      return sendJson(response, 200, { users: users.filter((candidate) => candidate.active !== false && !isPublicViewer(candidate)).map(publicUser) })
    }

    if (request.method === 'GET' && url.pathname === '/api/assignees') {
      const user = requireUser(request, response)
      if (!user) return
      return sendJson(response, 200, { users: users.filter((candidate) => candidate.role === 'editor').map(accountUser) })
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/aionui/attributions') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화를 시작할 수 있습니다.' })
      const body = await readJsonBody(request)
      const agentId = String(body.agentId ?? '').trim().slice(0, 120)
      const modelId = String(body.modelId ?? '').trim().slice(0, 240)
      const providerId = String(body.providerId ?? '').trim().slice(0, 120)
      const mapId = String(body.mapId ?? '').trim().slice(0, 120)
      const cardId = String(body.cardId ?? '').trim().slice(0, 120)
      const purpose = body.purpose === undefined ? 'card' : String(body.purpose).trim()
      let doorayApprovalContext = null
      if (purpose === 'dooray-response') {
        // 문서가 아직 없는 구성 제안도 지원하되 임의의 카드로 귀속하지 않는다.
        try {
          doorayApprovalContext = await doorayResponses.approvalContext(user.id, body.doorayApproval?.responseId, body.doorayApproval?.proposalRevision, { handoffId: body.doorayApproval?.handoffId })
          if (doorayApprovalContext.launch.mapId !== mapId || doorayApprovalContext.launch.cardId !== cardId) return sendJson(response, 409, { error: '승인한 담당 경로와 대화 시작 대상이 다릅니다.' })
          if (doorayApprovalContext.linkedConversation) return sendJson(response, 409, { error: '이미 시작한 승인 대화가 있습니다. 해당 대화에서 이어가 주세요.' })
          assertDoorayExecutionWorkspace(body.workspace)
        } catch (error) { return sendJson(response, error.status ?? 500, { error: error.message }) }
      }
      if (!agentId || !modelId || (!doorayApprovalContext && (!isValidMapId(mapId) || !cardId))) {
        return sendJson(response, 400, { error: 'AI 종류, 모델, 문서와 카드를 모두 지정해 주세요.' })
      }
      if (!isAiConversationPurpose(purpose)) {
        return sendJson(response, 400, { error: 'AI 대화 용도가 올바르지 않습니다.' })
      }
      const map = mapId ? await readMap(mapId) : null
      if ((!doorayApprovalContext || mapId) && (!map || map.trashedAt || (doorayApprovalContext && map.archivedAt) || !map.nodes.some((node) => node.id === cardId))) {
        return sendJson(response, 404, { error: 'AI 대화를 시작할 문서 또는 카드를 찾을 수 없습니다.' })
      }
      if (purpose === 'group-coordination') {
        const project = await groupProjects.forDocument(mapId)
        if (project?.role !== 'coordinator' || documentRoot(map)?.id !== cardId) return sendJson(response, 400, { error: '그룹 총괄 대화는 연결된 통합 관리 문서의 루트에서 시작해야 합니다.' })
      }
      if (purpose === 'shared-knowledge-review') {
        try {
          buildSharedKnowledgeReviewContext(map, cardId)
        } catch (error) {
          if (sendSharedKnowledgeMaintenanceError(response, error)) return
          throw error
        }
      }
      if (purpose === 'document-reconstruction') {
        const draftRequest = reconstructionRequests.get(String(body.reconstructionRequestId ?? ''))
        if (draftRequest.createdBy.id !== user.id || draftRequest.launchTarget.mapId !== mapId || draftRequest.launchTarget.cardId !== cardId) return sendJson(response, 403, { error: '정리 요청의 편집자와 시작 대상을 확인하세요.' })
        documentReconstruction.assertWritable(mapId)
      }

      if (purpose === 'card-layout') {
        const draftRequest = await cardLayoutRequests.get(String(body.cardLayoutRequestId ?? ''), publicUser(user))
        if (draftRequest.stale || draftRequest.state !== 'open' || !draftRequest.measurements || draftRequest.conversation || draftRequest.launchTarget.mapId !== mapId || draftRequest.launchTarget.cardId !== cardId) return sendJson(response, 409, { error: '배치 요청의 측정·대상·최신 상태를 확인하세요.' })
        documentReconstruction.assertWritable(mapId)
      }
      try {
        const { machineId: homeMachineId } = resolveTargetMachineForUser(user, body.machineId)
        try { body.workspace = await aiWorkspaceSettings.validateLaunch({ ...body, mapId, machineId: homeMachineId }) }
        catch (error) { return sendJson(response, error.status ?? 400, { error: error.message, code: 'AI_WORKSPACE_SELECTION_REQUIRED' }) }
        const [agents, providers, skills, mcpServers] = await Promise.all([
          fetchAionUiOn(homeMachineId, '/api/agents/management'),
          fetchAionUiOn(homeMachineId, '/api/providers'),
          fetchAionUiOn(homeMachineId, '/api/skills'),
          fetchAionUiOn(homeMachineId, '/api/mcp/servers'),
        ])
        const normalizedAgents = (Array.isArray(agents) ? agents : [])
          .filter((agent) => agent?.enabled !== false && agent?.installed === true)
          .map((agent) => normalizeAionUiAgent(agent, Array.isArray(providers) ? providers.filter((item) => item?.enabled !== false) : []))
        const normalizedSkills = normalizeAionUiSkills(skills)
        const normalizedMcpServers = normalizeAionUiMcpServers(mcpServers)
        const agent = normalizedAgents.find((candidate) => candidate.id === agentId)
        const model = agent?.models.find((candidate) => candidate.id === modelId
          && (!providerId || !candidate.providerId || candidate.providerId === providerId))
        if (!agent || !model) return sendJson(response, 400, { error: '선택한 AI 종류 또는 모델을 AionUi에서 확인할 수 없습니다.' })
        // Claude 멀티 계정: 사람의 선택이 정책 기본값보다 우선한다.
        const claudeAccountRole = claudeAccountRoleForPurpose(purpose)
        const claudeAccountId = resolveClaudeAccountSelection({
          accounts: agent.claudeAccounts,
          requested: body.claudeAccountId,
          policyAccountId: aiClaudeAccountPolicy.get(homeMachineId)[claudeAccountRole],
        })
        if (claudeAccountId && body.saveClaudeAccountDefault === true) {
          await aiClaudeAccountPolicy.set(homeMachineId, claudeAccountRole, claudeAccountId)
        }
        const claudeAccount = findClaudeAccount(agent.claudeAccounts, claudeAccountId)

        const agentName = agent.name.replace(/\s+/g, ' ').trim().slice(0, 80) || agent.id
        const modelName = model.label.replace(/\s+/g, ' ').trim().slice(0, 120) || model.id
        const authorName = formatAiAuthorName(agentName, modelName, claudeAccount)
        const attributionToken = randomBytes(32).toString('base64url')
        const completionToken = randomBytes(32).toString('base64url')
        const expiresAt = Date.now() + aiAttributionDurationMs
        for (const [tokenKey, attribution] of aiAttributions) {
          if (attribution.expiresAt <= Date.now()) aiAttributions.delete(tokenKey)
        }
        for (const [tokenKey, launch] of aiConversationLaunches) {
          if (launch.expiresAt <= Date.now()) aiConversationLaunches.delete(tokenKey)
        }
        aiAttributions.set(sessionTokenKey(attributionToken), {
          authorName,
          agentId: agent.id,
          agentName,
          modelId: model.id,
          modelName,
          providerId: model.providerId ?? null,
          mapId,
          cardId,
          homeMachineId,
          startedBy: user.id,
          selection: {
            ...aiConversationSelectionSnapshot(body, agent, model, normalizedSkills, normalizedMcpServers),
            ...(claudeAccountId ? { claudeAccountId } : {}),
          },
          createdAt: Date.now(),
          expiresAt,
        })
        aiConversationLaunches.set(sessionTokenKey(completionToken), {
          attributionKey: sessionTokenKey(attributionToken),
          mapId,
          cardId,
          homeMachineId,
          purpose,
          reconstructionRequestId: purpose === 'document-reconstruction' ? body.reconstructionRequestId : undefined,
          cardLayoutRequestId: purpose === 'card-layout' ? body.cardLayoutRequestId : undefined,
          doorayApproval: doorayApprovalContext ? body.doorayApproval : undefined,
          startedBy: user.id,
          expiresAt,
        })
        const completionBaseUrl = homeMachineId === machineRegistry.mainMachineId
          ? `http://127.0.0.1:${port}`
          : runnerCallbackBaseUrlForMachine(homeMachineId)
        if (!completionBaseUrl) {
          throw new SubMachinePayloadError('서브 머신의 AionUi Runner를 최신 버전으로 다시 시작한 뒤 시도해 주세요.')
        }
        const completionUrl = `${completionBaseUrl}/api/integrations/aionui/launches/${completionToken}/conversation`
        aiConversationLaunches.get(sessionTokenKey(completionToken)).completionUrl = completionUrl
        aiLaunchTracking.register(sessionTokenKey(completionToken), user.id, expiresAt)
        await persistAiAttributions()
        console.log('[AI attribution]', JSON.stringify({
          source: 'created', mapId, cardId, actorId: user.id, authorName,
          tokenHashPrefix: sessionTokenKey(attributionToken).slice(0, 12),
        }))
        return sendJson(response, 201, {
          attributionToken,
          completionUrl,
          statusUrl: `/api/integrations/aionui/launches/${completionToken}/status`,
          authorName,
          editorId: user.id,
          homeMachineId,
          homeMachineLabel: machineLabel(homeMachineId),
          workspace: body.workspace,
          ...(doorayApprovalContext ? { approvalRequest: doorayApprovalContext.launch.initialRequest } : {}),
          expiresAt,
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
        console.error('[AionUi attribution]', error)
        return sendJson(response, 503, { error: 'AionUi에서 선택한 AI 정보를 확인할 수 없습니다.' })
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/integrations/aionui/external-conversation-launches') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화를 시작할 수 있습니다.' })

      try {
        const payload = normalizeAionUiExternalLaunchPayload(await readJsonBody(request))
        const completionToken = parseMindNProgressCompletionToken(payload.completionUrl, [
          `http://127.0.0.1:${port}`,
          publicBaseUrl,
          ...runnerCallbackBaseUrls.values(),
        ])
        if (!completionToken) {
          return sendJson(response, 400, { error: 'AI 대화 완료 통보 주소가 올바르지 않습니다.' })
        }

        const launch = aiConversationLaunches.get(sessionTokenKey(completionToken))
        if (!launch || launch.expiresAt <= Date.now()) {
          if (launch) aiConversationLaunches.delete(sessionTokenKey(completionToken))
          return sendJson(response, 404, { error: 'AI 대화 시작 정보를 찾을 수 없습니다. 다시 시도해 주세요.' })
        }
        if (launch.startedBy !== user.id) {
          return sendJson(response, 403, { error: '다른 편집자의 AI 대화 시작 정보는 사용할 수 없습니다.' })
        }
        if (payload.completionUrl !== launch.completionUrl) {
          return sendJson(response, 409, { error: 'AI 대화 완료 통보 주소가 발급 정보와 일치하지 않습니다.' })
        }

        const attribution = aiAttributions.get(launch.attributionKey)
        if (!attribution
          || attribution.agentId !== payload.agentId
          || attribution.modelId !== payload.modelId
          || (payload.providerId && attribution.providerId && attribution.providerId !== payload.providerId)) {
          return sendJson(response, 409, { error: 'AI 종류와 모델 정보가 작성자 귀속 정보와 일치하지 않습니다.' })
        }

        if (launch.doorayApproval) {
          const context = await doorayResponses.approvalContext(user.id, launch.doorayApproval.responseId, launch.doorayApproval.proposalRevision, { handoffId: launch.doorayApproval.handoffId })
          if (context.linkedConversation) return sendJson(response, 409, { error: '이미 연결된 승인 대화에서 이어가 주세요.' })
          assertDoorayExecutionWorkspace(payload.workspace)
          if (!sameExecutionWorkspace(attribution.selection?.workspace, payload.workspace)) return sendJson(response, 409, { error: '확인한 작업공간과 실행할 작업공간이 다릅니다. 다시 시작해 주세요.' })
          if (!payload.prompt.includes(context.launch.initialRequest)) return sendJson(response, 409, { error: '승인 전문이 변경되거나 누락되었습니다. 다시 확인해 주세요.' })
        }
        if (!sameExecutionWorkspace(attribution.selection?.workspace, payload.workspace)) return sendJson(response, 409, { error: '확인한 작업공간과 실행 경로가 다릅니다. 다시 시작해 주세요.' })
        const claudeAccountId = claudeAccountRequestId(attribution.selection?.claudeAccountId)
        if (claudeAccountId) payload.claudeAccountId = claudeAccountId
        const ticket = await aiLaunchTracking.issue(sessionTokenKey(completionToken), payload, async () => {
          const result = await fetchAionUiOn(launch.homeMachineId, '/api/internal/external-conversation-launches', {
            method: 'POST',
            body: payload,
          })
          const launchUrl = createAionUiWebLaunchUrl(aionUiWebBaseUrlForMachine(launch.homeMachineId), result?.launchId)
          const desktopLaunchUrl = createAionUiDesktopLaunchUrl(result?.launchId)
          console.log('[AionUi launch ticket issued]', JSON.stringify({ mapId: launch.mapId, cardId: launch.cardId, homeMachineId: launch.homeMachineId }))
          return {
            launchId: result.launchId,
            expiresAt: result.expiresAt ?? null,
            launchUrl,
            desktopLaunchUrl,
            homeMachineId: launch.homeMachineId,
            homeMachineLabel: machineLabel(launch.homeMachineId),
          }
        })
        return sendJson(response, 201, ticket)
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        if (error instanceof AionUiExternalLaunchPayloadError) {
          return sendJson(response, 400, { error: error.message })
        }
        if (error instanceof SubMachinePayloadError) {
          return sendJson(response, 503, { error: error.message })
        }
        // 완료·변경된 승인으로 시작하려는 요청은 외부 서버 장애가 아닌 승인 충돌이다.
        if (error.status === 409) return sendJson(response, 409, { error: error.message })
        console.error('[AionUi external conversation launch]', error)
        return sendJson(response, 503, { error: 'AionUi 대화 시작 정보를 발급하지 못했습니다. 상태 확인 후 기존 시작 정보를 사용해 주세요.' })
      }
    }

    const aionUiLaunchStatusRoute = url.pathname.match(/^\/api\/integrations\/aionui\/launches\/([^/]+)\/status$/)
    if (aionUiLaunchStatusRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 대화 시작 상태를 확인할 수 있습니다.' })
      response.setHeader('Cache-Control', 'no-store')
      try {
        return sendJson(response, 200, aiLaunchTracking.read(sessionTokenKey(decodeURIComponent(aionUiLaunchStatusRoute[1])), user.id))
      } catch (error) {
        return sendJson(response, error.status ?? 503, { error: error.message })
      }
    }

    const aionUiLaunchCompletionRoute = url.pathname.match(/^\/api\/integrations\/aionui\/launches\/([^/]+)\/(conversation|confirm)$/)
    if (aionUiLaunchCompletionRoute && request.method === 'POST') {
      const tokenKey = sessionTokenKey(decodeURIComponent(aionUiLaunchCompletionRoute[1]))
      const launch = aiConversationLaunches.get(tokenKey)
      if (!launch || launch.expiresAt <= Date.now()) {
        aiConversationLaunches.delete(tokenKey)
        return sendJson(response, 404, { error: 'AI 대화 시작 정보를 찾을 수 없습니다.' })
      }
      const sendLaunchResult = (status, result) => {
        const finish = () => {
          aiLaunchTracking.finish(tokenKey, status, result)
          console.log('[AionUi launch confirmation]', JSON.stringify({ status, mapId: launch.mapId, cardId: launch.cardId, conversationId: result.conversationId ?? null }))
        }
        if (status >= 400 || !storageChanges.afterCommit(finish)) finish()
        return sendJson(response, status, result)
      }
      const body = await readJsonBody(request)
      let conversationId = String(body.conversationId ?? '').trim()
      if (aionUiLaunchCompletionRoute[2] === 'confirm') {
        const user = requireUser(request, response)
        if (!user) return
        if (!canEdit(user) || user.id !== launch.startedBy) return sendJson(response, 403, { error: '이 대화를 시작한 편집자만 연결을 다시 확인할 수 있습니다.' })
        conversationId = aiLaunchTracking.read(tokenKey, user.id).createdConversationId ?? ''
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(conversationId)) {
        return sendLaunchResult(400, { error: '올바르지 않은 AionUi 대화 ID입니다.' })
      }

      let reservation
      const withLaunchResources = (action) => withResources([{ key: 'catalog', mode: 'read' }], async () => {
        // 배치 대화 연결도 원본과 Ref 표시를 함께 재검증하므로 Ref 문서를 먼저 보호한다.
        const map = launch.cardLayoutRequestId && launch.mapId ? await readMap(launch.mapId) : null
        const references = referenceTargets(map ?? { nodes: [] })
        return withResources([
          ...references.map((target) => ({ key: `doc:${target.mapId}`, mode: 'read' })),
          ...(launch.mapId ? [`doc:${launch.mapId}`] : []), ...sharedAiStateFiles.map(resourceForFile),
          ...(launch.cardLayoutRequestId ? ['state:_card-layout-requests.json'] : []),
          ...(launch.reconstructionRequestId ? ['state:_document-reconstruction-requests.json'] : []),
          ...(launch.doorayApproval ? [`state:_dooray-responses/${launch.startedBy}.json`] : []),
        ], action)
      })
      try {
        reservation = await withLaunchResources(async () => {
          if (launchCallbackReservations.has(tokenKey)) throw storageResourceError('LAUNCH_CONFIRMATION_PENDING', '같은 시작 요청을 확인 중입니다.')
          const actor = launch.startedBy === integrationUser.id ? integrationUser
            : users.find((candidate) => candidate.id === launch.startedBy && candidate.active !== false)
          if (!actor || !canEdit(actor)) throw storageRequestError('REQUEST_FORBIDDEN', 403)
          if (aiConversationLaunches.get(tokenKey) !== launch || launch.expiresAt <= Date.now()) throw storageRequestError('LAUNCH_EXPIRED', 409)
          const map = launch.mapId ? await readMap(launch.mapId) : null
          if (launch.mapId) documentReconstruction.assertWritable(launch.mapId)
          const value = { token: randomUUID(), launchHash: storageDigest(launch), version: map?.version,
            lifecycle: storageDigest(documentReconstruction.metadata(launch.mapId)),
            attributionHash: storageDigest(aiAttributions.get(launch.attributionKey) ?? null) }
          launchCallbackReservations.set(tokenKey, value)
          return value
        })
        const conversation = await fetchAionUiOn(
          launch.homeMachineId,
          `/api/conversations/${encodeURIComponent(conversationId)}`,
        )
        if (!conversation || conversation.id !== conversationId) {
          return sendLaunchResult(409, { error: '생성된 AionUi 대화를 확인할 수 없습니다.' })
        }
        const resolvedAttribution = await resolveConversationAttribution(launch.mapId, launch.cardId, conversationId,
          launch.startedBy, aiAttributions.get(launch.attributionKey), { inferStartedBy: false }).catch(() => null)
        return await withLaunchResources(async () => {
        let reply
        const result = await storageChanges.run(async (change) => {
        reply = () => change.response?.()
        const stores = [aiAttributions, aiConversationAttributions, aiConversationOrigins, aiConversationLaunches]
        const snapshots = stores.map((store) => structuredClone([...store]))
        storageChanges.onRollback(() => stores.forEach((store, index) => { store.clear(); for (const [key, value] of snapshots[index]) store.set(key, value) }))
        currentStorageBudget()?.assert()
        const actorNow = launch.startedBy === integrationUser.id ? integrationUser
          : users.find((candidate) => candidate.id === launch.startedBy && candidate.active !== false)
        if (!actorNow || !canEdit(actorNow)) throw storageRequestError('REQUEST_FORBIDDEN', 403)
        const knownConversation = aiConversationOrigins.has(conversationId)
          || [...aiConversationAttributions.values(), ...aiAttributions.values()].some((record) => record.conversationId === conversationId)
        // 기존의 시작자 미상 기록에 새 시작 요청의 소유자를 덧씌우지 않는다.
        assertConversationOwner(actorNow, conversationId, { conversationId,
          startedBy: knownConversation ? undefined : launch.startedBy, homeMachineId: launch.homeMachineId })
        if (launchCallbackReservations.get(tokenKey)?.token !== reservation.token || aiConversationLaunches.get(tokenKey) !== launch
          || launch.expiresAt <= Date.now() || storageDigest(launch) !== reservation.launchHash
          || storageDigest(aiAttributions.get(launch.attributionKey) ?? null) !== reservation.attributionHash
          || storageDigest(documentReconstruction.metadata(launch.mapId)) !== reservation.lifecycle
          || (launch.mapId ? (await readMap(launch.mapId))?.version : undefined) !== reservation.version) {
          throw storageResourceError('LAUNCH_RESERVATION_CHANGED', '대화 시작 이후 문서·권한·예약 상태가 변경되었습니다. 다시 확인하세요.')
        }
        if (launch.mapId) documentReconstruction.assertWritable(launch.mapId)
        if (launch.purpose === 'dooray-response') {
          const actualWorkspace = aiConversationLinkFromAionUiConversation(conversation)?.workspace
          assertDoorayExecutionWorkspace(actualWorkspace)
          if (!sameExecutionWorkspace(aiAttributions.get(launch.attributionKey)?.selection?.workspace, actualWorkspace)) return sendLaunchResult(409, { error: '생성된 대화의 작업공간이 시작 요청과 다릅니다.' })
          const approvalOptions = { handoffId: launch.doorayApproval.handoffId, existingConversationId: conversationId }
          const context = await doorayResponses.approvalContext(launch.startedBy, launch.doorayApproval.responseId, launch.doorayApproval.proposalRevision, approvalOptions)
          if (context.linkedConversation && context.linkedConversation.conversationId !== conversationId) return sendLaunchResult(409, { error: '이미 연결된 승인 대화가 있습니다.' })
          // 담당이 없을 때만 구성용 대화로 연결한다. 담당이 있으면 아래 공통 카드
          // 연결·시작 카드 저장을 모두 마친 뒤 승인 실행을 허용한다.
          if (!launch.mapId && !launch.cardId) {
            aiLaunchTracking.observeConversation(tokenKey, conversationId)
            await doorayResponses.linkApprovalConversation(launch.startedBy, launch.doorayApproval.responseId, launch.doorayApproval.proposalRevision,
              { conversationId, homeMachineId: launch.homeMachineId, homeMachineRole: launch.homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub', linkedAt: new Date().toISOString() }, approvalOptions)
            const attribution = aiAttributions.get(launch.attributionKey)
            if (attribution) { attribution.conversationId = conversationId; await persistAiAttributions() }
            return sendLaunchResult(200, { conversationId, linked: true, purpose: launch.purpose })
          }
        }
        const map = await readMap(launch.mapId)
        const targetNode = map?.nodes.find((node) => node.id === launch.cardId)
        if (!map || map.trashedAt || !targetNode) {
          aiConversationLaunches.delete(tokenKey)
          return sendLaunchResult(404, { error: 'AI 대화를 연결할 문서 또는 카드를 찾을 수 없습니다.' })
        }
        const attribution = aiAttributions.get(launch.attributionKey)
        const origin = aiConversationOrigins.get(conversationId)
        if (origin && (origin.mapId !== launch.mapId || origin.cardId !== launch.cardId)) return sendLaunchResult(409, { error: '다른 카드에서 시작한 대화의 소속을 변경할 수 없습니다.' })
        aiLaunchTracking.observeConversation(tokenKey, conversationId)
        if (attribution) {
          attribution.conversationId = conversationId
          await persistAiAttributions()
        }
        if (launch.purpose === 'document-reconstruction') {
          await reconstructionRequests.linkConversation(launch.reconstructionRequestId, { id: conversationId, homeMachineId: launch.homeMachineId, linkedAt: new Date().toISOString() })
        }
        if (launch.purpose === 'card-layout') {
          await cardLayoutRequests.linkConversation(launch.cardLayoutRequestId, { id: conversationId, homeMachineId: launch.homeMachineId, linkedAt: new Date().toISOString() }, { id: launch.startedBy })
        }
        if (launch.purpose === 'shared-knowledge-review' || launch.purpose === 'document-reconstruction' || launch.purpose === 'card-layout') {
          rememberAiConversationOrigin({
            conversationId,
            mapId: launch.mapId,
            cardId: launch.cardId,
            startedBy: launch.startedBy,
            linkedAt: new Date().toISOString(),
            homeMachineId: launch.homeMachineId,
          })
          await persistAiConversationOrigins()
          aiConversationLaunches.delete(tokenKey)
          return sendLaunchResult(200, {
            conversationId,
            linked: false,
            purpose: launch.purpose,
          })
        }

        const actor = users.find((candidate) => candidate.id === launch.startedBy) ?? integrationUser
        const selection = attribution?.selection ?? {
          agent: attribution?.agentId ? { id: attribution.agentId, label: attribution.agentName ?? attribution.agentId } : null,
          model: attribution?.modelId ? { id: attribution.modelId, label: attribution.modelName ?? attribution.modelId } : null,
          providerId: attribution?.providerId ?? null,
          skills: [],
          mcpServers: [],
        }
        const conversationLink = normalizeAiConversationLink({
          conversationId,
          homeMachineId: launch.homeMachineId,
          ...selection,
          workspacePoolId: workspacePoolManager.poolForWorkspace(selection.workspace)?.poolId ?? null,
          startedBy: { id: actor.id, label: actor.name },
          startedAt: normalizedIsoDate(conversation.created_at),
          linkedAt: new Date().toISOString(),
        })
        const updatedMap = isAiConversationLinked(targetNode.data, conversationId) ? map : await saveMap(launch.mapId, {
          nodes: map.nodes.map((node) => node.id === launch.cardId
            ? {
                ...node,
                data: withAiConversationLink(node.data, conversationLink),
              }
            : node),
          edges: map.edges,
        }, actor, map.title, map.color, 'content')
        rememberAiConversationOrigin({
          conversationId,
          mapId: launch.mapId,
          cardId: launch.cardId,
          startedBy: launch.startedBy,
          linkedAt: conversationLink.startedAt ?? conversationLink.linkedAt,
          workspace: conversationLink.workspace,
          workspacePoolId: workspacePoolManager.poolForWorkspace(conversationLink.workspace)?.poolId ?? null,
          homeMachineId: launch.homeMachineId,
        })
        await persistAiConversationOrigins()
        if (attribution) {
          try {
            if (!resolvedAttribution) throw new Error('AIONUI_ATTRIBUTION_NOT_FOUND')
            await refreshConversationAttribution(launch.mapId, launch.cardId, conversationId, launch.startedBy, attribution, { resolvedAttribution })
          } catch (error) {
            const fallbackAttribution = {
              mapId: launch.mapId,
              cardId: launch.cardId,
              conversationId,
              authorName: attribution.authorName,
              agentId: attribution.agentId,
              agentName: attribution.agentName,
              modelId: attribution.modelId,
              modelName: attribution.modelName,
              providerId: attribution.providerId ?? null,
              homeMachineId: launch.homeMachineId,
              startedBy: launch.startedBy,
              linkedAt: normalizedIsoDate(conversation.created_at),
              refreshedAt: new Date().toISOString(),
            }
            aiConversationAttributions.set(conversationAttributionKey(launch.mapId, launch.cardId), fallbackAttribution)
            await persistAiConversationAttributions()
            console.warn('[AI conversation attribution link]', error)
          }
        }
        if (launch.purpose === 'dooray-response') {
          await doorayResponses.linkApprovalConversation(launch.startedBy, launch.doorayApproval.responseId, launch.doorayApproval.proposalRevision,
            { conversationId, mapId: launch.mapId, cardId: launch.cardId, homeMachineId: launch.homeMachineId,
              homeMachineRole: launch.homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub', linkedAt: conversationLink.linkedAt },
            { handoffId: launch.doorayApproval.handoffId })
        } else aiConversationLaunches.delete(tokenKey)
        broadcastEvent({
          type: 'ai-conversation-linked',
          mapId: launch.mapId,
          nodeId: launch.cardId,
          conversationId,
          conversation: conversationLink,
          sourceClientId: null,
          updatedAt: updatedMap.updatedAt,
          updatedBy: publicUser(actor),
        })
        storageChanges.afterCommit(() => {
          void trackStorageBackground(() => refreshAiConversationRuntimeForMap(launch.mapId)).catch((error) => {
            console.warn('[AI conversation runtime link refresh]', error)
          })
        })
        return sendLaunchResult(200, { conversationId, homeMachineId: launch.homeMachineId })
        })
        if (!response.headersSent && !response.destroyed) reply?.()
        return result
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        console.error('[AionUi conversation completion]', error)
        return sendLaunchResult(error.status ?? 503, { error: error.status ? error.message : '생성된 AionUi 대화를 확인하지 못했습니다.' })
      } finally {
        if (reservation && launchCallbackReservations.get(tokenKey)?.token === reservation.token) launchCallbackReservations.delete(tokenKey)
      }
    }

    const aionUiConversationTranscriptRoute = url.pathname.match(/^\/api\/integrations\/aionui\/conversations\/([^/]+)\/transcript$/)

    const groupDocumentInstructionsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/group-document-instructions$/)
    const aiDelegationsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-delegations$/)
    const aiDelegationCompletionRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-delegations\/complete$/)
    const aiDelegationRecoveryRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-delegations\/([^/]+)\/recover$/)
    const aiWorkspacesRoute = url.pathname === '/api/ai-workspaces'
    const aiWorkspaceCheckpointRoute = url.pathname.match(/^\/api\/ai-workspaces\/([^/]+)\/checkpoint$/)

    if (request.method === 'POST' && url.pathname === '/api/internal/ai-workspaces/synchronize-idle') {
      if (!hasValidIntegrationBearer(request)) {
        return sendJson(response, 401, { error: '올바른 MindNProgress 연동 토큰이 필요합니다.' })
      }
      const body = await readJsonBody(request)
      if (body.workspaceIds !== undefined && (!Array.isArray(body.workspaceIds) || body.workspaceIds.length > 100)) {
        return sendJson(response, 400, {
          error: 'workspaceIds는 최대 100개의 작업공간 ID 배열이어야 합니다.',
          code: 'AI_WORKSPACE_SYNC_INPUT_INVALID',
        })
      }
      try {
        const result = await workspacePoolManager.synchronizeIdleWorkersToIntegration({
          workspaceIds: body.workspaceIds,
        })
        return sendJson(response, 200, result)
      } catch (error) {
        if (error instanceof WorkspacePoolUnavailableError) {
          return sendJson(response, 409, {
            error: error.message,
            code: error.reasonCode ?? error.code,
            details: error.details,
          })
        }
        throw error
      }
    }

    if (aiWorkspacesRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 작업공간 풀을 조회할 수 있습니다.' })
      const scope = integrationRequestScope(request)
      const machineId = scope.conversationId ? conversationHomeMachineId(scope.conversationId) : machineRegistry.mainMachineId
      if (!machineAccessibleByUser(user, machineId)) return sendJson(response, 403, { error: '대화가 속한 머신의 작업공간을 조회할 권한이 없습니다.' })
      const snapshot = workspacePoolManager.publicSnapshot({
        conversationId: scope.conversationId,
        machineId,
      })
      return sendJson(response, 200, { ...snapshot, remotePools: snapshot.remotePools.filter((pool) => machineAccessibleByUser(user, pool.machineId)) })
    }

    if (aiWorkspaceCheckpointRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 작업공간 체크포인트를 생성할 수 있습니다.' })
      const leaseId = decodeURIComponent(aiWorkspaceCheckpointRoute[1])
      const scope = integrationRequestScope(request)
      const source = scope.mapId && scope.conversationId
        ? delegationSourceForRequest(scope, scope.mapId)
        : null
      if (scope.conversationId && !source) {
        return sendJson(response, 409, {
          error: '현재 AionUi 대화가 시작된 MindNProgress 카드를 확인할 수 없습니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_ORIGIN_NOT_FOUND',
          conversationId: scope.conversationId,
        })
      }
      if (source && scope.cardId && scope.cardId !== source.cardId) {
        return sendJson(response, 409, {
          error: '현재 MCP 범위와 AionUi 대화의 시작 카드가 일치하지 않습니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_ORIGIN_MISMATCH',
          conversationId: scope.conversationId,
          sourceCardId: source.cardId,
        })
      }
      const checkpointCardId = source?.cardId ?? scope.cardId
      if (!scope.mapId || !checkpointCardId) {
        return sendJson(response, 400, {
          error: '현재 AI 대화의 문서와 카드 범위가 필요합니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_SCOPE_REQUIRED',
        })
      }
      const body = await readJsonBody(request)
      const paths = Array.isArray(body.paths) ? body.paths : []
      const confirmNoChanges = body.confirmNoChanges === true
      if (!body.jobId || paths.length > 2_000) {
        return sendJson(response, 400, {
          error: '현재 jobId와 체크포인트에 포함할 변경 경로가 필요합니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_INPUT_INVALID',
        })
      }
      if (confirmNoChanges && (paths.length > 0 || body.commitMessage !== undefined)) {
        return sendJson(response, 400, {
          error: '무변경 확인에는 paths 또는 commitMessage를 전달할 수 없습니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_INPUT_INVALID',
        })
      }
      if (!confirmNoChanges && paths.length === 0) {
        return sendJson(response, 400, {
          error: '변경 체크포인트에는 한 개 이상의 paths가 필요합니다. 변경이 없다면 무변경 확인 도구를 사용하세요.',
          code: 'AI_WORKSPACE_CHECKPOINT_INPUT_INVALID',
        })
      }
      if (!confirmNoChanges && (!body.commitMessage || typeof body.commitMessage !== 'object')) {
        return sendJson(response, 400, {
          error: '변경 체크포인트에는 실제 변경을 설명하는 commitMessage가 필요합니다.',
          code: 'AI_WORKSPACE_CHECKPOINT_MESSAGE_REQUIRED',
          details: [{ commitMessage: checkpointCommitMessageExample }],
        })
      }
      let map = null
      try {
        map = await readMap(scope.mapId)
      } catch (error) {
        console.warn('[AI workspace checkpoint context]', error)
      }
      const card = map?.nodes.find((node) => node.id === checkpointCardId)
      try {
        const result = await workspacePoolManager.checkpoint(leaseId, {
          requestId: body.requestId,
          jobId: String(body.jobId),
          mapId: scope.mapId,
          cardId: checkpointCardId,
          conversationId: scope.conversationId,
          paths,
          confirmNoChanges,
          commitMessage: body.commitMessage,
          commitAuthorName: await aiWorkspaceCommitAuthorName({
            conversationId: source?.conversationId ?? scope.conversationId,
            mapId: scope.mapId,
            cardId: checkpointCardId,
            user,
          }),
          mnpContext: {
            mapId: scope.mapId,
            cardId: checkpointCardId,
            documentTitle: map?.title,
            cardTitle: card?.data?.label,
          },
        })
        return sendJson(response, result.noChanges ? 200 : 201, result)
      } catch (error) {
        if (error instanceof WorkspacePoolUnavailableError || error.status === 409 && error.reasonCode) {
          return sendJson(response, 409, {
            error: error.message,
            code: error.reasonCode ?? error.code,
            details: error.details,
          })
        }
        throw error
      }
    }

    if (aiDelegationCompletionRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 위임 완료를 확인할 수 있습니다.' })
      const mapId = decodeURIComponent(aiDelegationCompletionRoute[1])
      const scope = integrationRequestScope(request)
      if (!isValidMapId(mapId)
        || (scope.mapId && scope.mapId !== mapId)
        || !validAiConversationId(scope.conversationId)) {
        return sendJson(response, 400, {
          error: '현재 AI 대화의 문서와 대화 범위가 필요합니다.',
          code: 'AI_DELEGATION_COMPLETION_SCOPE_REQUIRED',
        })
      }
      const source = delegationSourceForRequest(scope, mapId)
      if (!source) {
        return sendJson(response, 409, {
          error: '현재 AionUi 대화가 시작된 MindNProgress 카드를 확인할 수 없습니다.',
          code: 'AI_DELEGATION_COMPLETION_ORIGIN_NOT_FOUND',
          conversationId: scope.conversationId,
        })
      }
      if (scope.cardId && scope.cardId !== source.cardId) {
        return sendJson(response, 409, {
          error: '현재 MCP 범위와 AionUi 대화의 시작 카드가 일치하지 않습니다.',
          code: 'AI_DELEGATION_COMPLETION_ORIGIN_MISMATCH',
          conversationId: scope.conversationId,
          sourceCardId: source.cardId,
        })
      }
      const targetCardId = source.cardId
      const map = await readMap(mapId)
      if (!map || map.trashedAt || !map.nodes.some((node) => node.id === targetCardId)) {
        return sendJson(response, 404, { error: 'AI 위임 완료 대상 문서 또는 카드를 찾지 못했습니다.' })
      }
      const candidates = explicitCompletionAiDelegationsForConversation(aiDelegations.values(), {
        mapId,
        targetCardId,
        targetConversationId: scope.conversationId,
      })
      if (candidates.length === 0) {
        return sendJson(response, 200, {
          accepted: false,
          required: false,
          state: 'not-required',
          instruction: '현재 카드와 AI 대화에는 명시적 완료 신호가 필요한 위임이 없습니다. 중단 없이 진행된 위임은 최종 답변을 마치면 자동으로 상위 AI에 보고됩니다.',
        })
      }
      if (candidates.length > 1) {
        return sendJson(response, 409, {
          error: '명시적 완료를 기다리는 AI 위임이 여러 개라 자동으로 선택할 수 없습니다.',
          code: 'AI_DELEGATION_EXPLICIT_COMPLETION_AMBIGUOUS',
          delegations: candidates.map(delegationPublicView),
        })
      }
      const delegation = candidates[0]
      const dispatchPath = `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.childOperationId)}`
      try {
        const dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation), dispatchPath)
        const dispatchState = String(dispatch?.state ?? '').trim()
        if (dispatchState !== 'waiting_resume') {
          if (dispatchState === 'failed' || dispatchState === 'recovery_required') {
            const code = dispatchState === 'failed'
              ? 'AI_DELEGATION_CHILD_ALREADY_FAILED'
              : 'AI_DELEGATION_CHILD_RECOVERY_REQUIRED'
            return sendJson(response, 409, {
              error: dispatchState === 'failed'
                ? `현재 AI 위임은 이미 실패 상태라 완료 신호를 받을 수 없습니다. (${code})`
                : `현재 AI 위임은 복구가 필요한 상태라 완료 신호보다 위임 복구가 먼저 필요합니다. (${code})`,
              code,
              state: dispatchState,
              delegation: delegationPublicView(delegation),
            })
          }
          if (['starting', 'waiting_resource', 'running', 'completed'].includes(dispatchState)) {
            return sendJson(response, 200, {
              accepted: false,
              required: false,
              state: dispatchState,
              delegation: delegationPublicView(delegation),
              instruction: dispatchState === 'completed'
                ? '현재 위임은 이미 완료됐습니다. MindNProgress가 상위 AI 재개 상태를 동기화합니다.'
                : '현재 위임은 사용자 중지 후 재개를 기다리는 상태가 아니므로 별도 완료 신호가 필요하지 않습니다. 실제 작업의 최종 답변을 마치면 AionCore가 자동으로 완료를 확정하고 상위 AI에 보고합니다.',
            })
          }
          return sendJson(response, 409, {
            error: `AionCore가 알 수 없는 AI 위임 상태를 반환했습니다. (AI_DELEGATION_EXPLICIT_COMPLETION_STATE_UNKNOWN: ${dispatchState || 'empty'})`,
            code: 'AI_DELEGATION_EXPLICIT_COMPLETION_STATE_UNKNOWN',
            state: dispatchState || null,
            delegation: delegationPublicView(delegation),
          })
        }
        const confirmation = await fetchAionUiOn(
          delegationTargetMachineId(delegation),
          `${dispatchPath}/complete`,
          {
            method: 'POST',
            body: { conversationId: scope.conversationId },
          },
        )
        const requestedAt = new Date().toISOString()
        const updated = await updateAiDelegation(delegation.id, {
          explicitCompletionRequestedAt: requestedAt,
          explicitCompletionTurnId: confirmation.turnId ?? null,
          explicitCompletionRequestedBy: user.id,
        })
        return sendJson(response, 202, {
          accepted: confirmation.accepted === true,
          required: true,
          turnId: confirmation.turnId ?? null,
          delegation: delegationPublicView(updated),
          instruction: '현재 턴의 최종 답변을 마치면 AionCore가 위임 완료를 확정하고 상위 AI 재개 절차를 진행합니다.',
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        const code = error?.code ?? 'AI_DELEGATION_EXPLICIT_COMPLETION_FAILED'
        const turnNotActive = code === 'EXTERNAL_DISPATCH_COMPLETION_TURN_NOT_ACTIVE'
        return sendJson(response, error?.status === 404 ? 404 : 409, {
          error: turnNotActive
            ? `현재 AI 대화에 진행 중인 턴이 없어 완료 신호를 연결할 수 없습니다. 실제 작업 턴의 최종 답변 전에 호출하세요. (${code})`
            : `AionCore가 현재 AI 위임의 명시적 완료 신호를 받지 못했습니다. (${code})`,
          code,
        })
      }
    }

    if (aiDelegationRecoveryRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 위임을 복구할 수 있습니다.' })
      const parentMapId = decodeURIComponent(aiDelegationRecoveryRoute[1])
      const delegationId = decodeURIComponent(aiDelegationRecoveryRoute[2])
      const requestScope = integrationRequestScope(request)
      const source = delegationSourceForRequest(requestScope, parentMapId)
      const humanAction = !hasValidIntegrationBearer(request) && Boolean(getSignedInUser(request))
      if (!isValidMapId(parentMapId) || !isValidAiDelegationId(delegationId) || (!source && !humanAction)) {
        return sendJson(response, 400, { error: '복구할 AI 위임의 문서, 대화 또는 위임 ID가 올바르지 않습니다.' })
      }

      let delegation = aiDelegations.get(delegationId)
      if (!delegation || (delegation.parentMapId ?? delegation.mapId) !== parentMapId) {
        return sendJson(response, 404, { error: '복구할 AI 위임을 찾을 수 없습니다.' })
      }
      assertConversationOwner(user, delegation.targetConversationId)
      const mapId = delegation.mapId
      const recoveryAvailability = aiDelegationRecoveryAvailability(delegation)
      const busyRecoveryOperation = aiDelegationBusyRecoveryOperation(delegation)
      const retryIntegration = recoveryAvailability?.recoveryAvailable === true
        && recoveryAvailability.recommendedAction === 'retry-integration'
      const correctionAvailable = recoveryAvailability?.recommendedAction === 'correct-integration-result'
      if (!humanAction && delegation.parentCardId !== source.cardId) {
        return sendJson(response, 403, {
          error: '이 위임을 관리하는 상위 카드에서만 복구할 수 있습니다.',
          code: 'AI_DELEGATION_RECOVERY_ORIGIN_MISMATCH',
        })
      }
      const body = await readJsonBody(request)
      const recoveryAuthorization = { editorId: user.id, human: humanAction,
        source: humanAction ? null : { mapId: parentMapId, cardId: source.cardId, conversationId: source.conversationId ?? null } }
      try {
        const repeated = integrationRecoveryQueue.repeat(delegation.id, body, recoveryAuthorization)
        if (repeated) return integrationRecoveryResponse(response, repeated)
      } catch (error) {
        return sendJson(response, error.status ?? 409, { error: error.message, code: error.code })
      }
      if (delegation.resultCorrection && (['completed', 'superseded', 'closed'].includes(delegation.state)
        || aiDelegationSucceeded(delegation))) {
        return sendJson(response, 409, {
          error: '이미 종료되었거나 통합이 완료된 결과 정정 위임은 다시 실행할 수 없습니다.',
          code: 'AI_DELEGATION_RECOVERY_NOT_REQUIRED',
          delegation: delegationPublicView(delegation),
        })
      }
      // 원격 결과가 메인 통합 단계에서 멈춘 위임은 봉인된 결과를 다시 통합하면 된다.
      // 하위 AI를 다시 실행하지 않도록 재개 요청을 접수하지 않고 원격 작업공간 풀의 통합 재시도를 안내한다.
      if (recoveryAvailability?.failureCategory === 'remote-integration') {
        return sendJson(response, 409, {
          error: recoveryAvailability.message,
          code: 'AI_DELEGATION_REMOTE_INTEGRATION_RETRY_REQUIRED',
          recovery: recoveryAvailability,
          delegation: delegationPublicView(delegation),
        })
      }
      const retryableParentWakeFailure = ['parent-wake-failed', 'failed', 'waiting-usage-limit', 'waiting-rate-limit', 'waiting-model-capacity'].includes(delegation.state)
        && recoveryAvailability?.recoveryAvailable === true
        && recoveryAvailability.recommendedAction === 'resume-existing'
      const retryableChildRecovery = retryableParentWakeFailure || recoveryAvailability?.failureCategory === 'recovery-dispatch-busy'
      if (!['recovery-required', 'integration-recovery-required', 'waiting-child-resume'].includes(delegation.state)
        && !retryableParentWakeFailure && !retryIntegration && !correctionAvailable && !delegation.pendingRecovery
        && !delegation.resultCorrection) {
        return sendJson(response, 409, {
          error: `현재 위임 상태(${delegation.state})는 명시적인 재시작 복구 대상이 아닙니다.`,
          code: 'AI_DELEGATION_RECOVERY_NOT_REQUIRED',
          delegation: delegationPublicView(delegation),
        })
      }

      if (!retryIntegration && !await aionCoreSupportsExplicitCompletionAfterInterruption(delegationTargetMachineId(delegation))) {
        return sendJson(response, 503, {
          error: '현재 실행 중인 AionCore가 중단 후 명시적 완료 신호를 지원하지 않습니다. AionCore를 최신 빌드로 재기동해 주세요.',
          code: 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE',
        })
      }

      const instruction = String(body.instruction ?? '').trim()
      const resultCorrection = body.recoveryMode === 'correct-integration-result'
      const conflictRecovery = (delegation.state === 'integration-recovery-required'
        && delegation.workspaceResult?.status === 'awaiting-conflict-resolution') || delegation.pendingRecovery?.conflictRecovery === true
      let trackedEolRecovery
      if (body.trackedEolRecovery !== undefined) {
        if (!conflictRecovery || resultCorrection) return sendJson(response, 400, { error: '줄바꿈 보존·정리는 중단된 통합 충돌 재개에만 지정할 수 있습니다.' })
        try { trackedEolRecovery = normalizeTrackedEolRecovery(body.trackedEolRecovery) }
        catch (error) { return sendJson(response, 400, { error: error.message, reasonCode: error.reasonCode }) }
      }
      let untrackedMetaRecovery
      if (body.untrackedMetaRecovery !== undefined) {
        if (!retryIntegration || recoveryAvailability.failureCategory !== 'integration-git-lock' || resultCorrection) {
          return sendJson(response, 400, { error: '메타 보존 승인은 완료된 통합 Git 잠금 실패의 재시도에만 사용할 수 있습니다.' })
        }
        try { untrackedMetaRecovery = normalizeUntrackedMetaRecovery(body.untrackedMetaRecovery) }
        catch (error) { return sendJson(response, 400, { error: error.message, reasonCode: error.reasonCode }) }
      }
      if (delegation.resultCorrection?.phase === 'held') return sendJson(response, 409, { error: '결과 정정 실행 또는 Git 상태를 확인할 수 없어 통합 잠금을 유지하고 있습니다. 수동 증거 검토가 필요합니다.', code: 'AI_DELEGATION_RESULT_CORRECTION_HELD' })
      if (body.recoveryMode !== undefined && !resultCorrection) return sendJson(response, 400, { error: '지원하지 않는 복구 모드입니다.' })
      if (delegation.resultCorrection && !resultCorrection) return sendJson(response, 409, { error: '진행 중인 결과 정정에는 같은 복구 모드를 명시해야 합니다.' })
      if (correctionAvailable && !resultCorrection) return sendJson(response, 409, { error: '통합 대기 결과 정정은 recoveryMode=correct-integration-result를 명시해야 합니다.', code: 'AI_DELEGATION_RESULT_CORRECTION_OPT_IN_REQUIRED' })
      if (resultCorrection && !correctionAvailable && !delegation.pendingRecovery && !delegation.resultCorrection) return sendJson(response, 409, { error: '현재 위임은 통합 대기 결과 정정 대상이 아닙니다.' })
      const sourceRevision = Number(body.sourceRevision)
      if (!instruction || instruction.length > 100_000
        || !Number.isInteger(sourceRevision) || sourceRevision < 1) {
        return sendJson(response, 400, { error: '복구 지시와 최신 문서 version이 필요합니다.' })
      }
      const missingDispatchLink = delegation.state === 'recovery-required' && !delegation.targetConversationId
        && delegation.strategy === 'new' && Boolean(delegation.workspaceLease && delegation.pendingSelection && delegation.childOperationId)
      const conflictingResumeDispatch = delegation.state === 'recovery-required' && delegation.strategy === 'resume'
        && delegation.failureReasonCode === 'AI_WORKSPACE_CONVERSATION_CONFLICT'
        && Boolean(delegation.targetConversationId && delegation.workspaceLease && delegation.pendingSelection && delegation.childOperationId)
      await validateAiDelegationAction(request, delegation, body, true, { requireConversationLinks: !missingDispatchLink })
      // 작업공간 마무리까지 끝났는데 완료 기록만 남기지 못해 lease 대조에서 복구 필요가 된 위임은 다시 실행하지 않는다.
      // 같은 실행이 같은 lease로 끝났음을 AionCore에서 확인한 뒤 실행 중으로 되돌려 다음 확인 주기에 완료 처리를 이어간다.
      if (delegation.state === 'recovery-required' && delegation.childStatus === 'interrupted-by-workspace-conflict') {
        const finalizedLease = finalizedOwnWorkspaceLease(delegation)
        if (finalizedLease) {
          const dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation),
            `/api/internal/external-conversation-dispatches/${encodeURIComponent(delegation.childOperationId ?? delegation.id)}`)
          if (aiDelegationLostCompletionResumable(delegation, finalizedLease, dispatch)) {
            const resumedAt = new Date().toISOString()
            const updated = await updateAiDelegation(delegation.id, { state: 'running', completionResumedAt: resumedAt, completionResumedBy: user.id })
            return sendJson(response, 202, {
              delegation: delegationPublicView(updated), executionRequested: false, completionResumed: true,
              message: '작업공간 마무리는 끝났고 완료 기록만 남기지 못한 위임입니다. 다시 실행하지 않고 다음 확인 주기에 완료 처리를 이어갑니다.',
            })
          }
        }
      }
      if (resultCorrection && delegation.resultCorrection?.instructionHash
        && delegation.resultCorrection.instructionHash !== createHash('sha256').update(instruction).digest('hex')) {
        return sendJson(response, 409, { error: '기존 결과 정정 요청과 지시가 다릅니다. 기존 요청을 확인하세요.', code: 'AI_DELEGATION_RESULT_CORRECTION_REQUEST_MISMATCH' })
      }
      if (delegation.pendingRecovery) {
        try {
          const updated = await settlePendingAiRecovery(delegation, { allowDispatch: resultCorrection || conflictRecovery })
          if (updated.rejectedCheckpointRecovery?.operationId === delegation.pendingRecovery.operationId && !updated.pendingRecovery) {
            return sendJson(response, 409, { error: updated.recoveryDispatchError, code: 'AI_DELEGATION_CHECKPOINT_RECOVERY_RETRY_READY',
              delegation: delegationPublicView(updated), executionRequested: false })
          }
          if (updated.recoveryDispatchRejection?.operationId === updated.recoveryOperationId) return sendJson(response, 409, {
            error: '대상 대화가 사용 중이어서 복구 실행을 시작하지 않았습니다. 기존 작업과 작업공간을 보존했습니다.',
            code: 'AI_DELEGATION_RECOVERY_CONVERSATION_BUSY', delegation: delegationPublicView(updated), executionRequested: false,
          })
          return sendJson(response, 202, { delegation: delegationPublicView(updated), repeated: true, recovery: { operationId: updated.recoveryOperationId, attempt: updated.recoveryAttempt, reusedConversation: true, reusedWorkspace: Boolean(updated.workspaceLease) } })
        } catch (shutdownError) {
          throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
          return sendJson(response, 409, { error: '이전 복구 요청의 전달 여부를 확인하지 못했습니다. 중복 실행을 막기 위해 새 요청을 만들지 않았습니다. 상태 다시 확인이 필요합니다.', code: 'AI_DELEGATION_RECOVERY_DISPATCH_UNCERTAIN' })
        }
      }
      const competing = activeAiDelegationsForConversation(aiDelegations.values(), { mapId, targetCardId: delegation.targetCardId, targetConversationId: delegation.targetConversationId, excludeId: delegation.id })
      if (competing.length) return sendJson(response, 409, { error: '같은 대화에서 다른 위임이 진행 중입니다.', code: 'AI_DELEGATION_ALREADY_ACTIVE' })

      let map = await readMap(mapId)
      let parentMap = parentMapId === mapId ? map : await readMap(parentMapId)
      const parentCard = parentMap?.nodes.find((node) => node.id === delegation.parentCardId)
      const targetCard = map?.nodes.find((node) => node.id === delegation.targetCardId)
      if (!map || map.trashedAt || !parentMap || parentMap.trashedAt || !parentCard || !targetCard) {
        return sendJson(response, 404, { error: '상위 카드 또는 위임 대상 카드를 찾을 수 없습니다.' })
      }
      if (delegation.groupId && await groupProjects.authorizeDelegation(parentMap, parentCard.id, map, targetCard.id) !== delegation.groupId) return sendJson(response, 409, { error: '그룹 소속 또는 총괄 문서가 변경되었습니다.' })
      if (parentMap.version !== sourceRevision) {
        return sendJson(response, 409, {
          error: `문서가 변경되었습니다. 최신 버전 ${parentMap.version}을 다시 확인해 주세요.`,
          currentVersion: parentMap.version,
        })
      }
      if (missingDispatchLink || conflictingResumeDispatch) {
        try {
          const restored = await restoreConfirmedAiDelegationDispatch(delegation, map, parentMap, user)
          delegation = restored.delegation
          map = restored.map
          if (parentMapId === mapId) parentMap = map
        } catch (error) {
          return sendJson(response, error.status ?? 409, { error: error.message, code: error.code ?? 'AI_DELEGATION_RECOVERY_UNCONFIRMED', details: error.details })
        }
      }
      const restoredTargetCard = map.nodes.find((node) => node.id === delegation.targetCardId)
      if (!isAiConversationLinked(restoredTargetCard.data, delegation.targetConversationId)) {
        return sendJson(response, 409, { error: '위임 대상 카드와 기존 AI 대화의 연결을 확인할 수 없습니다.' })
      }
      if (resultCorrection && delegation.resultCorrection?.phase === 'dispatched'
        && ['starting', 'running', 'waiting-resource', 'waiting-integration'].includes(delegation.state)) {
        return sendJson(response, 202, { delegation: delegationPublicView(delegation), repeated: true,
          recovery: { operationId: delegation.resultCorrection.operationId, reusedConversation: true, reusedWorkspace: true } })
      }

      if (retryIntegration) {
        try {
          if (aiDelegationReportResult(delegation).availability === 'integrity-failed') {
            return sendJson(response, 409, { error: '기존 완료 결과의 해시 또는 실행 턴이 변경되어 통합 재시도를 거부합니다.', code: 'AI_DELEGATION_RESULT_INTEGRITY_FAILED' })
          }
          const receipt = await integrationRecoveryQueue.accept(delegation.id,
            body, recoveryAuthorization, recoveryAvailability.failureCategory, { untrackedMetaRecovery })
          // 승인·요청 ID를 영속 저장한 뒤 응답한다. 긴 Git 검증은 HTTP 수명과 분리한다.
          setImmediate(() => startIntegrationRecovery(delegation.id))
          return integrationRecoveryResponse(response, receipt)
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          const message = `통합을 재시도하지 못했습니다: ${error?.message ?? String(error)}`
          return sendJson(response, error.status ?? 409, {
            error: message, message,
            code: error?.code ?? 'AI_DELEGATION_INTEGRATION_RECOVERY_FAILED',
            ...(error?.reasonCode ? { reasonCode: error.reasonCode } : {}),
          })
        }
      }

      const linked = aiConversationLinksFromData(restoredTargetCard.data)
        .find((candidate) => candidate.conversationId === delegation.targetConversationId)
      assertConversationOwner(user, delegation.targetConversationId, linked)
      let selection
      try {
        const conversation = await fetchAiConversationRuntime(delegation.targetConversationId)
        const runtime = normalizeAiConversationRuntime(delegation.targetConversationId, conversation)
        if (runtime.state !== 'idle') {
          return sendJson(response, 409, {
            error: `대상 대화가 ${runtime.state} 상태이므로 지금 복구할 수 없습니다.`,
            runtime,
          })
        }
        const recovered = aiConversationLinkFromAionUiConversation(conversation)
        if ((resultCorrection || conflictRecovery) && (!recovered?.workspace || !aiDelegationWorkspaceLeaseMatches(delegation.workspaceLease,
          { ...delegation.workspaceLease, projectRoot: recovered.workspace }))) {
          return sendJson(response, 409, { error: '원 담당 대화의 실제 작업공간이 기존 lease와 일치하지 않습니다.' })
        }
            selection = aiDelegationSelectionFromSource({
          ...recovered,
          ...linked,
          agent: linked?.agent ?? recovered?.agent,
          model: linked?.model ?? recovered?.model,
          mode: linked?.mode ?? recovered?.mode,
          thoughtLevel: linked?.thoughtLevel ?? recovered?.thoughtLevel,
          skills: linked?.skills?.length ? linked.skills : recovered?.skills,
          mcpServers: linked?.mcpServers?.length ? linked.mcpServers : recovered?.mcpServers,
          workspace: delegation.workspaceLease?.projectRoot ?? linked?.workspace ?? recovered?.workspace,
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        return sendJson(response, 503, { error: `이어갈 AionUi 대화 상태를 확인하지 못했습니다: ${error?.message ?? String(error)}` })
      }
      if (!selection) return sendJson(response, 409, { error: '복구할 AI 대화의 실행 환경을 확인하지 못했습니다.' })

      let workspaceLease = delegation.recoveryWorkspaceLease ?? delegation.workspaceLease ?? null
      let reactivatedWorkspaceLease = false
      let replacedWorkspaceLease = Boolean(delegation.recoveryWorkspaceLease && delegation.recoveryWorkspaceLease.leaseId !== delegation.workspaceLease?.leaseId)
      const continuingCorrection = resultCorrection && delegation.resultCorrection?.phase === 'dispatched'
      const recoveryAttempt = delegation.resultCorrection?.phase === 'preparing'
        ? delegation.resultCorrection.attempt : Math.max(Number(delegation.recoveryAttempt ?? 0), Number(delegation.rejectedCheckpointRecovery?.attempt ?? 0)) + 1
      const integrationRecovery = delegation.state === 'integration-recovery-required'
      const operationId = resultCorrection
        ? continuingCorrection ? boundedAionOperationId(delegation.id, `correct-${recoveryAttempt}`)
          : delegation.resultCorrection?.operationId ?? boundedAionOperationId(delegation.id, `correct-${recoveryAttempt}`)
        : boundedAionOperationId(delegation.id, `${integrationRecovery ? 'integrate-' : ''}recover-${recoveryAttempt}`)
      let rejectedDispatch
      let interruptedProof
      if (retryableChildRecovery && recoveryAvailability.failureCategory === 'dispatch-database-transient') {
        try {
          rejectedDispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, {
            machineId: delegationTargetMachineId(delegation), operationId: delegation.childOperationId, phase: 'recovery',
          })
          const storedLease = workspacePoolManager.state?.leases?.[workspaceLease?.leaseId]
          assertAiDelegationDatabaseRejection(delegation, rejectedDispatch, storedLease)
          await validateAiDelegationAction(request, aiDelegations.get(delegation.id), body, true)
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendJson(response, 409, { error: error.message, code: 'AI_DELEGATION_DATABASE_REJECTION_UNCONFIRMED', executionRequested: false, storedStatePreserved: true })
        }
      }
      if (retryableChildRecovery && recoveryAvailability.failureCategory === 'upstream-interrupted' && delegation.workspaceLease?.leaseId) {
        try {
          interruptedProof = await readAiDelegationInterruptedProof(fetchAionUiOn, {
            machineId: delegationTargetMachineId(delegation), delegation,
            origin: aiConversationOrigins.get(delegation.targetConversationId),
          })
          await validateAiDelegationAction(request, aiDelegations.get(delegation.id), body, true)
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendJson(response, error.status ?? 409, { error: error.message,
            code: error.code ?? 'AI_DELEGATION_INTERRUPTED_SOURCE_UNCONFIRMED',
            ...(error.proofHoldReason ? { proofHoldReason: error.proofHoldReason } : {}),
            executionRequested: false, storedStatePreserved: true })
        }
      }
      if (busyRecoveryOperation) {
        try {
          rejectedDispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, {
            machineId: delegationTargetMachineId(delegation), operationId: busyRecoveryOperation, phase: 'recovery',
          })
          if (!aiDelegationBusyDispatchRejected(rejectedDispatch, delegation.targetConversationId, busyRecoveryOperation)
            || !aiDelegationWorkspaceLeaseMatches(workspaceLease ?? null, rejectedDispatch.workspaceLease ?? null)) {
            throw new Error('복구 접수 거절의 원 실행·대화·lease를 확인하지 못했습니다.')
          }
          await validateAiDelegationAction(request, aiDelegations.get(delegation.id), body, true)
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendJson(response, 409, { error: error.message, code: 'AI_DELEGATION_RECOVERY_REJECTION_UNCONFIRMED', executionRequested: false })
        }
      }
      if (workspaceLease?.leaseId) {
        let correctionIntentSaved = false
        try {
          const scope = { mapId, cardId: targetCard.id, conversationId: delegation.targetConversationId }
          if (resultCorrection) {
            const previousOperationId = delegation.childOperationId
            const resumingCorrection = continuingCorrection || Boolean(delegation.resultCorrection?.previousOperationId)
            let previousDispatch, completionProof = null
            const verifyHistoricalCompletion = async () => {
              if (resumingCorrection) throw new AiDelegationSourceCompletionError('first-completed-source-required')
              try {
                return await readAiDelegationSourceCompletionProof(fetchAionUiOn, {
                  machineId: delegationTargetMachineId(delegation), delegation,
                  origin: aiConversationOrigins.get(delegation.targetConversationId),
                })
              } catch (error) {
                throwIfRuntimeStopping(error, runtimeLifecycle.signal)
                if (error instanceof AiDelegationSourceCompletionError) throw error
                throw new AiDelegationSourceCompletionError(`history-read-unavailable-${Number.isInteger(error?.status) ? error.status : 'unknown'}`)
              }
            }
            try {
              previousDispatch = await readAiDelegationDispatchStatus(fetchAionUiOn, {
                machineId: delegationTargetMachineId(delegation), operationId: previousOperationId, phase: 'child',
              })
            } catch (error) {
              throwIfRuntimeStopping(error, runtimeLifecycle.signal)
              if (error.code !== 'AI_DELEGATION_STATUS_NOT_FOUND' || resumingCorrection) throw error
              completionProof = await verifyHistoricalCompletion()
            }
            // 첫 prepare 중단의 재요청도 원문 증거를 다시 대사한다. pending POST 재전달은 기존 경로다.
            if (!resumingCorrection && delegation.resultCorrection?.phase === 'preparing'
              && delegation.resultCorrection.originalCompletionProof) {
              completionProof ??= await verifyHistoricalCompletion()
              if (JSON.stringify(completionProof) !== JSON.stringify(delegation.resultCorrection.originalCompletionProof)) {
                throw new AiDelegationSourceCompletionError('historical-proof-changed')
              }
            }
            const terminalStates = resumingCorrection ? ['completed', 'failed', 'recovery_required', 'waiting_resume'] : ['completed']
            if (!previousDispatch && !completionProof) throw new AiDelegationSourceCompletionError('original-completion-missing')
            if (completionProof) assertAiDelegationSourceCompletionLease(workspacePoolManager.state?.leases?.[workspaceLease.leaseId], completionProof, scope)
            if (previousDispatch && (!terminalStates.includes(previousDispatch.state) || previousDispatch.operationId !== previousOperationId || previousDispatch.conversationId !== delegation.targetConversationId
              || !aiDelegationWorkspaceLeaseMatches(workspaceLease, previousDispatch.workspaceLease)
              || (!resumingCorrection && previousDispatch.turnId !== delegation.childTurnId)
              || aiDelegationReportResult(delegation).availability === 'integrity-failed')) throw new Error('기존 실행 종료·담당자·lease·캡처 무결성을 확인하지 못했습니다.')
            if (!delegation.resultCorrection) {
              const attemptHistory = aiDelegationAttemptHistory(delegation, '승인된 통합 대기 결과 정정의 원문과 후보 보존')
              if (completionProof) attemptHistory.at(-1).originalCompletionProof = structuredClone(completionProof)
              delegation = await updateAiDelegation(delegation.id, {
                resultCorrection: { operationId, attempt: recoveryAttempt, phase: 'preparing',
                  ...(completionProof ? { originalCompletionProof: completionProof } : {}),
                  instructionHash: createHash('sha256').update(instruction).digest('hex'), requestedAt: new Date().toISOString() },
                attemptHistory,
              })
              correctionIntentSaved = true
            }
            if (continuingCorrection) {
              delegation = await updateAiDelegation(delegation.id, {
                resultCorrection: { ...delegation.resultCorrection, phase: 'preparing', operationId, attempt: recoveryAttempt,
                  previousOperationId },
                attemptHistory: aiDelegationAttemptHistory(delegation, '중단된 결과 정정 실행 종료 확인 후 같은 lease 재개'),
              })
            }
            workspaceLease = await (delegation.resultCorrection.previousOperationId
              ? workspacePoolManager.resumeIntegrationResultCorrection(workspaceLease.leaseId, {
                  ...scope, expectedLease: workspaceLease, previousOperationId: delegation.resultCorrection.previousOperationId,
                  operationId, instructionHash: delegation.resultCorrection.instructionHash,
                })
              : workspacePoolManager.prepareIntegrationResultCorrection(workspaceLease.leaseId, {
                  ...scope, expectedLease: workspaceLease, operationId, instructionHash: delegation.resultCorrection.instructionHash,
                  ...(completionProof ? { expectedCompletionProof: completionProof } : {}),
                }))
          } else if (conflictRecovery) {
            await verifyIntegrationConflictRecoverySource(delegation)
            workspaceLease = await workspacePoolManager.resumeIntegrationConflict(workspaceLease.leaseId, {
              ...scope, expectedLease: workspaceLease, trackedEolRecovery, actor: recoveryAuthorization,
            })
          } else if (retryableChildRecovery && delegation.workspaceResult?.status === 'failed-clean' && !delegation.recoveryWorkspaceLease) {
            const replacement = await workspacePoolManager.acquire({
              ...scope, cardLabel: targetCard.data.label, workspaceHint: workspaceLease.projectRoot,
              replacesLeaseId: workspaceLease.leaseId,
            })
            if (!replacement) throw new Error('복구할 작업공간 풀이 등록되어 있지 않습니다.')
            workspaceLease = await workspacePoolManager.reuseLease(replacement.leaseId, scope)
            replacedWorkspaceLease = true
          } else workspaceLease = await (retryableChildRecovery
            ? workspacePoolManager.reactivateQuarantinedLease(workspaceLease.leaseId, {
                mapId,
                cardId: targetCard.id,
                conversationId: delegation.targetConversationId,
                failureCategory: recoveryAvailability.failureCategory,
                ...(rejectedDispatch ? { rejectedDispatch } : {}),
                ...(interruptedProof ? { interruptedProof } : {}),
              })
            : workspacePoolManager.reuseLease(workspaceLease.leaseId, {
                mapId,
                cardId: targetCard.id,
                conversationId: delegation.targetConversationId,
              }))
          reactivatedWorkspaceLease = retryableChildRecovery && !replacedWorkspaceLease
          selection.workspace = workspaceLease.projectRoot
          await updateAiDelegation(delegation.id, { recoveryWorkspaceLease: workspaceLease })
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendJson(response, 409, {
            error: `기존 작업공간 lease를 복구하지 못했습니다: ${error?.message ?? String(error)}`,
            code: error?.code ?? 'AI_DELEGATION_WORKSPACE_RECOVERY_FAILED',
            ...(error?.reasonCode ? { reasonCode: error.reasonCode } : {}),
            ...(error instanceof AiDelegationSourceCompletionError ? { proofHoldReason: error.proofHoldReason, executionRequested: false,
              storedStatePreserved: !correctionIntentSaved, ...(correctionIntentSaved ? { preparationIntentPreserved: true } : {}) } : {}),
          })
        }
      }

      const { token: attributionToken, attribution } = issueDelegatedAttribution({
        mapId,
        cardId: targetCard.id,
        conversationId: delegation.targetConversationId,
        selection,
        startedBy: delegation.startedBy ?? user.id,
        homeMachineId: delegationTargetMachineId(delegation),
      })
      try {
        await persistAiAttributions()
      } catch (error) {
        aiAttributions.delete(sessionTokenKey(attributionToken))
        if (reactivatedWorkspaceLease || replacedWorkspaceLease) {
          try {
            await finalizeDelegationWorkspace({ ...delegation, workspaceLease }, 'failed', delegation.childError ?? delegation.workspaceResult?.childError)
          } catch {
            // Preserve the attribution persistence error below.
          }
        }
        return sendJson(response, 503, {
          error: `AI 위임 복구 귀속을 저장하지 못했습니다: ${error?.message ?? String(error)}`,
          code: 'AI_DELEGATION_RECOVERY_ATTRIBUTION_FAILED',
        })
      }

      const recoveryContext = { ...delegation, workspaceLease }
      const recoveryConversationDisplay = await resolveAiConversationDisplay(
        delegation.targetConversationId,
        delegationTargetMachineId(delegation),
      )
      const replacementNotice = replacedWorkspaceLease
        ? '이전 작업공간은 변경 없이 반납되어 MindNProgress가 복구용 작업공간을 새로 배정했습니다. 과거 대화에 남은 경로·브랜치·lease 대신 이번 전문의 할당된 작업공간과 .ai-session.json을 사용하세요.\n\n'
        : ''
      const correctionNotice = resultCorrection ? `# 통합 대기 결과 정정\n\n기존 후보와 원문은 감사 자료로 보존했습니다. 현재 배정된 source 브랜치에서 원 요구사항과 checkpoints를 대사하고 본인이 우발적으로 추가한 파일만 원복하세요. integration 사용자 파일은 삭제·이동·덮어쓰지 마세요. Git reset/rebase/직접 커밋으로 이력을 바꾸지 말고 mindnprogress_checkpoint_ai_workspace로 새 변경 체크포인트를 만드세요. 정정 중 자동 통합은 중지되며 명시적 완료 후 새 후보를 구성합니다.\n\n` : ''
      const requestedInstruction = correctionNotice + replacementNotice + (integrationRecovery
        ? `${delegation.workspaceResult?.status === 'checkpoint-required'
            ? workspaceCheckpointInstruction(delegation, delegation.workspaceResult)
            : workspaceConflictInstruction(delegation, delegation.workspaceResult)}\n\n${delegationRecoveryInstruction(recoveryContext, instruction, recoveryAvailability, recoveryConversationDisplay.displayLabel)}`
        : delegationRecoveryInstruction(recoveryContext, instruction, resultCorrection
          ? { failureCategory: 'integration-result-correction' } : recoveryAvailability, recoveryConversationDisplay.displayLabel))
      const delegatedInstruction = buildDelegatedInstruction({
        mapId,
        cardId: targetCard.id,
        editorId: delegation.startedBy ?? user.id,
        attributionToken,
        instruction: requestedInstruction,
        workspaceLease,
        sourceConversation: await resolveAiConversationSource(delegation.parentConversationId, delegationParentMachineId(delegation), delegationTargetMachineId(delegation)),
      })

      const dispatchBody = { operationId, actorConversationId: delegation.parentConversationId, strategy: 'resume',
        explicitCompletionAfterInterruption: true, targetConversationId: delegation.targetConversationId,
        ...(workspaceLease ? { workspaceLease } : {}), instruction: delegatedInstruction }
      let dispatch
      const requestedAt = new Date().toISOString()
      await updateAiDelegation(delegation.id, {
        pendingRecovery: { operationId, attempt: recoveryAttempt, sourceState: delegation.state, integrationRecovery, resultCorrection, conflictRecovery, workspaceLease,
          ...(integrationRecovery && delegation.workspaceResult?.status === 'checkpoint-required' ? { checkpointInstructionVersion: 1 } : {}),
          ...(resultCorrection || conflictRecovery ? { dispatchBody } : {}), requestedAt },
        attemptHistory: aiDelegationAttemptHistory(delegation, '사용자가 승인 범위의 기존 작업 재개 요청', requestedAt),
        ...(interruptedProof ? { interruptedRecoveryProof: interruptedProof } : {}),
      })
      try {
        dispatch = await fetchAionUiOn(delegationTargetMachineId(delegation), '/api/internal/external-conversation-dispatches', {
          method: 'POST',
          timeoutMs: 30_000,
          body: dispatchBody,
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        dispatch = await retryDispatchStatus(() => fetchAionUiOn(delegationTargetMachineId(delegation), `/api/internal/external-conversation-dispatches/${encodeURIComponent(operationId)}`), runtimeLifecycle.signal)
        if (!dispatch) {
          // 접수 여부가 불명확하면 대화 귀속과 lease를 보존한다. 토큰 삭제나 새 실행으로
          // 진행 중일 수 있는 작업을 손상시키지 않고, 저장된 operation의 조회만 허용한다.
          await updateAiDelegation(delegation.id, { recoveryDispatchError: error?.message ?? '복구 전달 확인 대기' })
          return sendJson(response, error?.status === 409 ? 409 : 503, {
            error: `AionUi에 복구 작업을 전달하지 못했습니다: ${error?.message ?? String(error)}`,
          })
        }
      }

      if (!aiDelegationWorkspaceLeaseMatches(workspaceLease, dispatch?.workspaceLease ?? null)
          || String(dispatch?.conversationId ?? '').trim() !== delegation.targetConversationId
          || ((resultCorrection || conflictRecovery) && (dispatch?.operationId !== operationId
            || !['starting', 'running', 'waiting_resource', 'waiting_resume', 'recovery_required', 'completed', 'failed'].includes(dispatch?.state)))) {
        aiAttributions.delete(sessionTokenKey(attributionToken))
        await persistAiAttributions()
        try {
          if (workspaceLease?.leaseId) await workspacePoolManager.quarantine(
            workspaceLease.leaseId,
            'AionCore가 사용량 제한 복구에 사용한 대화 또는 작업공간 lease가 기존 위임과 일치하지 않습니다.',
          )
        } catch {
          // The response below remains the primary recovery failure.
        }
        if (resultCorrection) await updateAiDelegation(delegation.id, { state: 'recovery-required',
          pendingRecovery: null,
          resultCorrectionDispatchEvidence: { operationId, conversationId: dispatch.conversationId, workspaceLease: dispatch.workspaceLease, state: dispatch.state },
          resultCorrection: { ...delegation.resultCorrection, phase: 'held' },
          recoveryDispatchError: '결과 정정 실행의 대화 또는 lease가 불일치하여 통합 잠금을 유지합니다.' })
        return sendJson(response, 409, {
          error: 'AionCore가 사용량 제한 복구에 사용한 대화 또는 작업공간 lease가 기존 위임과 일치하지 않습니다.',
          code: 'AI_DELEGATION_RECOVERY_EXECUTION_MISMATCH',
        })
      }

      if (!resultCorrection && aiDelegationBusyDispatchRejected(dispatch, delegation.targetConversationId, operationId)) {
        aiAttributions.delete(sessionTokenKey(attributionToken))
        await persistAiAttributions()
        const current = aiDelegations.get(delegation.id)
        const updated = await updateAiDelegation(delegation.id, rejectedAiDelegationRecoveryPatch(current,
          current.pendingRecovery, dispatch))
        return sendJson(response, 409, {
          error: '대상 대화가 사용 중이어서 복구 실행을 시작하지 않았습니다. 기존 작업과 작업공간을 보존했습니다.',
          code: 'AI_DELEGATION_RECOVERY_CONVERSATION_BUSY', delegation: delegationPublicView(updated), executionRequested: false,
        })
      }

      attribution.conversationId = delegation.targetConversationId
      const now = new Date().toISOString()
      const nextState = integrationRecovery
        ? integrationDelegationState(dispatch.state)
        : (dispatch.state === 'waiting_resource'
            ? 'waiting-resource'
            : dispatch.state === 'waiting_resume' ? 'waiting-child-resume' : 'starting')
      const updated = await updateAiDelegation(delegation.id, {
        state: nextState,
        ...(resultCorrection ? { resultCorrection: { ...delegation.resultCorrection, phase: 'dispatched' } } : {}),
        pendingRecovery: null,
        recoveryWorkspaceLease: null,
        recoveryDispatchError: null,
        recoveryDispatchRejection: null,
        childOperationId: integrationRecovery ? delegation.childOperationId : operationId,
        integrationOperationId: integrationRecovery ? operationId : delegation.integrationOperationId,
        recoveryAttempt,
        recoveryOperationId: operationId,
        recoveryInstructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
        recoveryInstructionHash: createHash('sha256').update(instruction).digest('hex'),
        recoveryRequestedAt: now,
        recoveryRequiredAt: null,
        recoverySourceState: delegation.state,
        recoveryFailureCategory: retryableChildRecovery
          ? recoveryAvailability.failureCategory
          : delegation.recoveryFailureCategory,
        childError: integrationRecovery ? delegation.childError : null,
        ...(resultCorrection ? { childStatus: null, workspaceResult: null, workspaceError: null, childCompletedAt: null } : {}),
        integrationError: integrationRecovery ? null : delegation.integrationError,
        childTurnId: integrationRecovery ? delegation.childTurnId : (dispatch.turnId ?? null),
        integrationTurnId: integrationRecovery ? (dispatch.turnId ?? null) : delegation.integrationTurnId,
        ...(retryableChildRecovery ? {
          childStatus: null,
          parentError: null,
          parentDispatchState: null,
          parentTurnId: null,
          completedAt: null,
          childCompletedAt: null,
          workspaceResult: null,
          workspaceError: null,
        } : {}),
        ...(integrationRecovery ? {} : {
          childResultSnapshot: null,
          childResultHash: null,
          childResultTurnId: null,
          childResultCapturedAt: null,
          childResultCaptureAttemptedAt: null,
          reportReceipt: null, reportWaitReason: null,
          reportPayloadHash: null,
          reportResultAvailability: null,
          reportResultHash: null,
          reportResultTurnId: null,
          reportPreparedAt: null,
        }),
        workspaceLease,
      })
      return sendJson(response, 202, {
        delegation: delegationPublicView(updated),
        recovery: { operationId, attempt: recoveryAttempt, reusedConversation: true, reusedWorkspace: Boolean(workspaceLease) && !replacedWorkspaceLease, replacedWorkspace: replacedWorkspaceLease },
      })
    }

    if (groupDocumentInstructionsRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendGroupDocumentInstructionResponse(
        response, 403, 'GROUP_DOCUMENT_INSTRUCTION_EDITOR_REQUIRED', '편집자만 그룹 문서 지시 내역을 확인할 수 있습니다.',
      )
      const parentMapId = decodeURIComponent(groupDocumentInstructionsRoute[1])
      if (!isValidMapId(parentMapId)) return sendGroupDocumentInstructionResponse(
        response, 400, 'GROUP_DOCUMENT_INSTRUCTION_MAP_INVALID', '총괄 문서 ID가 올바르지 않습니다.',
      )
      const targetMapId = String(url.searchParams.get('targetMapId') ?? '').trim()
      const instructionId = String(url.searchParams.get('instructionId') ?? '').trim()
      const includeContent = url.searchParams.get('includeContent') === 'true'
      const instructions = [...groupDocumentInstructions.values()]
        .filter((instruction) => instruction.parentMapId === parentMapId
          && (!targetMapId || instruction.targetMapId === targetMapId)
          && (!instructionId || instruction.id === instructionId))
        .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)))
        .map((instruction) => groupDocumentInstructionPublicView(instruction, { includeContent }))
      // 단건 조회의 빈 목록을 "지시 없음"으로 오해하지 않도록 명시적으로 알린다.
      if (instructionId && !instructions.length) return sendGroupDocumentInstructionResponse(
        response, 404, 'GROUP_DOCUMENT_INSTRUCTION_NOT_FOUND', '이 총괄 문서에서 보낸 지시 중 해당 instructionId를 찾지 못했습니다. 발신 총괄 문서 ID와 instructionId를 확인해 주세요.',
        { parentMapId, instructions },
      )
      return sendGroupDocumentInstructionResponse(
        response, 200, 'GROUP_DOCUMENT_INSTRUCTION_LISTED', '그룹 문서 지시 내역을 조회했습니다.',
        { parentMapId, instructions },
      )
    }

    if (groupDocumentInstructionsRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendGroupDocumentInstructionResponse(
        response, 403, 'GROUP_DOCUMENT_INSTRUCTION_EDITOR_REQUIRED', '편집자만 그룹 문서 지시를 전달할 수 있습니다.',
      )
      const parentMapId = decodeURIComponent(groupDocumentInstructionsRoute[1])
      const requestScope = integrationRequestScope(request)
      const source = delegationSourceForRequest(requestScope, parentMapId)
      if (!isValidMapId(parentMapId) || !source) return sendGroupDocumentInstructionResponse(
        response, requestScope.conversationId ? 409 : 400,
        requestScope.conversationId ? 'GROUP_DOCUMENT_INSTRUCTION_ORIGIN_NOT_FOUND' : 'GROUP_DOCUMENT_INSTRUCTION_SCOPE_REQUIRED',
        requestScope.conversationId
          ? '현재 AionUi 대화가 시작된 그룹 총괄 루트 카드를 확인할 수 없습니다.'
          : '현재 그룹 총괄 루트 카드의 문서와 대화 범위가 필요합니다.',
      )
      if (source.conversationId) assertConversationOwner(user, source.conversationId)
      const body = await readJsonBody(request)
      const id = String(body.idempotencyKey ?? '').trim()
      const targetMapId = String(body.targetMapId ?? '').trim()
      let strategy = String(body.strategy ?? '').trim()
      let requestedConversationId = String(body.conversationId ?? '').trim()
      const targetConversationRole = body.targetConversationRole ?? 'primary'
      let conversationAssessmentId = String(body.conversationAssessmentId ?? '').trim()
      const contextOverride = requestedAiConversationContextOverride(body)
      const instructionType = String(body.instructionType ?? '').trim()
      const approvalScope = String(body.approvalScope ?? '').trim()
      const approvalEvidence = String(body.approvalEvidence ?? '').trim()
      const instructionText = String(body.instruction ?? '').trim()
      const decisionReason = String(body.decisionReason ?? '').trim()
      const sourceRevision = Number(body.sourceRevision)
      const targetRevision = Number(body.targetRevision)
      const groupProjectVersion = Number(body.groupProjectVersion)
      const requestedReplyTarget = normalizeGroupDocumentReplyTarget(body.replyTarget)
      if (!isValidGroupDocumentInstructionId(id)
        || !isValidMapId(targetMapId) || targetMapId === parentMapId
        || !['resume', 'new'].includes(strategy)
        || (requestedConversationId && !validAiConversationId(requestedConversationId))
        || !['primary', 'auxiliary'].includes(targetConversationRole)
        || (conversationAssessmentId && !/^[a-f0-9]{64}$/.test(conversationAssessmentId))
        || contextOverride === undefined || (contextOverride && strategy !== 'resume')
        || !GROUP_DOCUMENT_INSTRUCTION_TYPES.includes(instructionType)
        || !GROUP_DOCUMENT_INSTRUCTION_SCOPES.includes(approvalScope)
        || !approvalEvidence || approvalEvidence.length > 10_000
        || !instructionText || instructionText.length > 100_000
        || !decisionReason || decisionReason.length > 1_000
        || !Number.isInteger(sourceRevision) || sourceRevision < 1
        || !Number.isInteger(targetRevision) || targetRevision < 1
        || !Number.isInteger(groupProjectVersion) || groupProjectVersion < 1
        || !requestedReplyTarget) {
        return sendGroupDocumentInstructionResponse(
          response, 400, 'GROUP_DOCUMENT_INSTRUCTION_REQUEST_INVALID', '그룹 문서 지시 값이 올바르지 않습니다.',
        )
      }
      if (!isNewGroupDocumentInstructionIdAllowed(id) && !groupDocumentInstructions.has(id)) {
        return sendGroupDocumentInstructionResponse(response, 400, 'GROUP_DOCUMENT_INSTRUCTION_ID_UNSUPPORTED',
          `새 그룹 문서 지시 idempotencyKey는 ${RUNNER_SAFE_ID_RULE}해야 합니다. 콜론 등 다른 문자가 있으면 서브 머신 Runner가 실행 상태 조회를 거부합니다.`)
      }
      if (containsApprovalEvidenceDuplicate({ approvalEvidence, instruction: instructionText })) {
        return sendGroupDocumentInstructionResponse(
          response,
          400,
          'GROUP_DOCUMENT_INSTRUCTION_DUPLICATE_APPROVAL_EVIDENCE',
          '승인 근거 전문이 실행 지시에 중복되어 있습니다. approvalEvidence에는 승인 발언·출처·승인 범위만, instruction에는 실행 계획·제외 범위·완료 및 회신 조건만 작성해 다시 요청하세요.',
        )
      }
      if (strategy === 'resume' && (body.newConversation?.claudeAccountId !== undefined || body.newConversation?.claudeAccountNumber !== undefined)) {
        return sendGroupDocumentInstructionResponse(response, 400, 'GROUP_DOCUMENT_INSTRUCTION_CLAUDE_ACCOUNT_REQUIRES_NEW',
          '기존 대화의 Claude 계정은 변경할 수 없습니다. 지정한 계정을 사용하려면 strategy=new로 새 대화를 요청하세요.')
      }
      let aiPolicyRequest = null
      try {
        aiPolicyRequest = parseAiDelegationPolicyRequest(body)
      } catch (error) {
        return sendGroupDocumentInstructionResponse(response, error.status, 'GROUP_DOCUMENT_INSTRUCTION_POLICY_REQUEST_INVALID', error.message)
      }
      if (aiPolicyRequest?.override && strategy === 'new'
        && !(String(body.newConversation?.agentId ?? '').trim() && String(body.newConversation?.modelId ?? '').trim())) {
        return sendGroupDocumentInstructionResponse(response, 400, 'GROUP_DOCUMENT_INSTRUCTION_POLICY_REQUEST_INVALID',
          'aiPolicyOverride로 위임 규칙과 다른 설정을 쓰려면 사용자가 지정한 agentId·modelId를 newConversation에 함께 전달하세요.')
      }
      return await groupProjects.exclusive(async () => {
        const [parentMap, targetMap] = await Promise.all([readMap(parentMapId), readMap(targetMapId)])
        const parentCard = parentMap?.nodes.find((node) => node.id === source.cardId)
        const targetCard = documentRoot(targetMap)
        if (!parentMap || parentMap.trashedAt || !targetMap || targetMap.trashedAt || !parentCard || !targetCard) {
          return sendGroupDocumentInstructionResponse(
            response, 404, 'GROUP_DOCUMENT_INSTRUCTION_CARD_NOT_FOUND', '총괄 문서 또는 대상 문서의 원본 루트 카드를 찾을 수 없습니다.',
          )
        }
        const groupId = await groupProjects.authorizeDocumentInstruction(parentMap, parentCard.id, targetMap, targetCard.id)
        if (!groupId) return sendGroupDocumentInstructionResponse(
          response, 400, 'GROUP_DOCUMENT_INSTRUCTION_TARGET_OUTSIDE_GROUP',
          '그룹 문서 지시는 등록된 총괄 문서의 루트 AI가 같은 그룹의 다른 문서 원본 루트 AI에만 전달할 수 있습니다.',
        )
        const requestSignature = createGroupDocumentInstructionSignature({
          parentMapId,
          parentCardId: parentCard.id,
          targetMapId,
          targetRevision,
          groupProjectVersion,
          sourceRevision,
          strategy,
          conversationId: requestedConversationId,
          machineId: body.machineId,
          instructionType,
          approvalScope,
          approvalEvidence,
          instruction: instructionText,
          decisionReason,
          replyTarget: requestedReplyTarget,
          newConversation: body.newConversation,
          contextOverride,
          aiPolicy: aiDelegationPolicySignature(aiPolicyRequest),
          targetConversationRole,
        })
        const existing = groupDocumentInstructions.get(id)
        if (existing) {
          if (existing.requestSignature !== requestSignature) return sendGroupDocumentInstructionResponse(
            response, 409, 'GROUP_DOCUMENT_INSTRUCTION_IDEMPOTENCY_CONFLICT',
            '같은 idempotencyKey가 다른 그룹 문서 지시에 사용되었습니다.',
          )
          const reason = groupDocumentInstructionReason(existing)
          return sendGroupDocumentInstructionResponse(response, 200, 'GROUP_DOCUMENT_INSTRUCTION_REPEATED',
            `같은 지시 요청이 이미 접수되어 기존 상태를 반환했습니다. ${reason.message}`,
            { instruction: groupDocumentInstructionPublicView(existing, { includeContent: true }), repeated: true })
        }
        const groupContext = await groupProjects.context(groupId)
        if (parentMap.version !== sourceRevision || targetMap.version !== targetRevision
          || groupContext.project.version !== groupProjectVersion) {
          return sendGroupDocumentInstructionResponse(
            response, 409, 'GROUP_DOCUMENT_INSTRUCTION_REVISION_CONFLICT',
            '그룹 기준 또는 문서 버전이 변경되었습니다. 최신 그룹 문맥과 두 문서를 다시 확인한 뒤 지시 전문을 검토하세요.',
            { current: { sourceRevision: parentMap.version, targetRevision: targetMap.version, groupProjectVersion: groupContext.project.version } },
          )
        }
        const parentAttribution = delegationParentAttribution(request, source, parentCard, user)
        if (!parentAttribution?.conversationId
          || (source.conversationId && !isAiConversationLinked(parentCard.data, source.conversationId))) {
          return sendGroupDocumentInstructionResponse(
            response, 409, 'GROUP_DOCUMENT_INSTRUCTION_ORIGIN_LINK_MISSING',
            '현재 AI 대화와 그룹 총괄 루트 카드의 연결을 확인할 수 없습니다.',
          )
        }

        // 구형 호출도 담당 모델 검증을 생략하지 않는다. 기존 요청의 멱등 서명은 위에서 유지한다.
        aiPolicyRequest ??= { workType: instructionType === 'validation' ? 'review' : 'other', analysisDepth: 'standard', override: null }
        const primaryBeforeRequest = primaryAiConversationIdFromData(targetCard.data)
        // 규칙 표는 지시를 실행할 머신의 것을 쓴다. 담당 후보 판단에 규칙이 먼저 필요하므로 머신을 미리 정한다.
        // 기존 대화(현재 담당·지정한 보조 대화)에 지시하면 그 대화의 머신, 새 대화는 명시 > 총괄 대화의 서브 머신 > 편집자 기본 머신이다.
        // 담당이 규칙과 맞지 않아 새 대화로 바뀌어도 기존 담당 머신에 만들므로 같은 표가 맞다(machineId를 명시한 경우만 다를 수 있다).
        // 새 대화 머신을 정할 수 없는 요청은 뒤의 머신 확인에서 같은 이유로 거부된다.
        const aiPolicyConversationId = targetConversationRole === 'primary' ? primaryBeforeRequest
          : strategy === 'resume' ? requestedConversationId : ''
        let aiPolicyMachineId = ''
        if (aiPolicyConversationId) {
          aiPolicyMachineId = conversationHomeMachineId(aiPolicyConversationId,
            aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === aiPolicyConversationId))
        } else {
          try {
            aiPolicyMachineId = resolveNewConversationMachine(user, { requestedMachineId: body.machineId,
              requesterMachineId: conversationHomeMachineId(source.conversationId, source) }).machineId
          } catch (error) { if (!(error instanceof SubMachinePayloadError)) throw error }
        }
        const aiPolicyTable = aiDelegationPolicies.forMachine(aiPolicyMachineId)
        const aiPolicySnapshot = aiPolicyTable.policy
        const aiPolicyCardLevel = aiDelegationCardLevel(targetCard.id, documentRoot(targetMap)?.id)
        const aiPolicyRule = !aiPolicyRequest.override
          ? resolveAiDelegationPolicyRule(aiPolicyRequest, aiPolicyCardLevel, aiPolicySnapshot) : null
        let primaryResolution = null
        const inspectedConversations = new Map()
        try {
          if (targetConversationRole === 'primary' && aiPolicyRule) {
            primaryResolution = await resolvePrimaryConversationPolicy(targetCard.data, aiPolicyRule, async (link) => {
              assertConversationOwner(user, link.conversationId, link)
              let conversation
              try { conversation = await fetchAiConversationRuntime(link.conversationId, link) }
              catch (error) { if (error.status === 404) return null; throw error }
              inspectedConversations.set(link.conversationId, conversation)
              const model = String(conversation?.extra?.current_model_id ?? '').trim()
                || aiConversationLinkFromAionUiConversation(conversation)?.model?.id || link.model?.id
              if (!model) throw new Error('연결된 대화의 현재 모델을 확인할 수 없습니다.')
              return { modelId: model, backend: conversation?.extra?.backend }
            }, { handoffOnBackendChange: true })
          }
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendGroupDocumentInstructionResponse(response, 503, 'GROUP_DOCUMENT_INSTRUCTION_PRIMARY_LOOKUP_UNAVAILABLE',
            '규칙에 맞는 담당 후보를 확인하지 못했습니다. 조회 실패를 후보 없음으로 판단해 새 대화를 만들지 않았습니다.')
        }
        if (primaryResolution) {
          strategy = primaryResolution.strategy
          requestedConversationId = primaryResolution.conversationId ?? ''
          // 담당 후보가 바뀌었으므로 이전 대화의 평가 ID와 포화 예외는 재사용하지 않는다.
          conversationAssessmentId = ''
        } else {
          const targetConversation = resolveGroupInstructionConversation(targetCard.data, {
            strategy, conversationId: requestedConversationId, targetConversationRole, overrideEvidence: aiPolicyRequest.override?.evidence,
          })
          if (!targetConversation.valid) return sendGroupDocumentInstructionResponse(response, 409,
            targetConversation.reasonCode, targetConversation.message, { primaryConversationId: targetConversation.primaryConversationId })
          requestedConversationId = targetConversation.conversationId
        }

        let targetHomeMachineId
        let targetMachineSource = null
        try {
          const chosenLink = aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === requestedConversationId)
          const previousLink = aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === primaryBeforeRequest)
          const newMachine = strategy === 'resume' ? null : resolveNewConversationMachine(user, {
            requestedMachineId: body.machineId,
            preferredMachineId: primaryResolution && primaryBeforeRequest ? conversationHomeMachineId(primaryBeforeRequest, previousLink) : '',
            requesterMachineId: conversationHomeMachineId(source.conversationId, source),
          })
          targetMachineSource = newMachine?.machineSource ?? 'existing-conversation'
          targetHomeMachineId = strategy === 'resume'
            ? conversationHomeMachineId(requestedConversationId, chosenLink)
            : newMachine.machineId
          if (strategy === 'resume') {
            assertConversationOwner(user, requestedConversationId, chosenLink)
            const requestedMachineId = String(body.machineId ?? '').trim()
            const normalizedRequestedMachineId = normalizeMachineId(requestedMachineId)
            if (!primaryResolution && requestedMachineId && (!normalizedRequestedMachineId || normalizedRequestedMachineId !== targetHomeMachineId)) {
              return sendGroupDocumentInstructionResponse(response, 409, 'GROUP_DOCUMENT_INSTRUCTION_MACHINE_MISMATCH',
                '기존 문서 AI 대화는 생성된 머신에서만 이어갈 수 있습니다.')
            }
            resolveTargetMachineForUser(user, targetHomeMachineId)
          }
        } catch (error) {
          if (error instanceof SubMachinePayloadError) return sendGroupDocumentInstructionResponse(response, 400, 'GROUP_DOCUMENT_INSTRUCTION_MACHINE_INVALID', error.message)
          throw error
        }

        let selection
        let appliedContextOverride = null
        if (strategy === 'resume') {
          const linked = aiConversationLinksFromData(targetCard.data)
            .find((candidate) => candidate.conversationId === requestedConversationId)
          if (!linked) return sendGroupDocumentInstructionResponse(
            response, 400, 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_INVALID',
            '이어갈 대화는 대상 문서의 원본 루트 카드에 연결된 conversationId여야 합니다.',
          )
          try {
            const conversation = inspectedConversations.get(requestedConversationId) ?? await fetchAiConversationRuntime(requestedConversationId, linked)
            const contextHealth = await inspectAiConversationContextHealth(requestedConversationId, conversation, targetHomeMachineId, {}, linked.model?.id)
            if (primaryResolution) conversationAssessmentId = contextHealth.assessmentId
            if (!conversationAssessmentId) return sendGroupDocumentInstructionResponse(
              response, 409, 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_ASSESSMENT_REQUIRED',
              '기존 문서 AI 대화 이어가기는 최신 문맥 상태 평가가 필요합니다. 대상 루트 카드의 대화 후보를 다시 조회하세요.',
              { contextHealth },
            )
            if (conversationAssessmentId !== contextHealth.assessmentId) return sendGroupDocumentInstructionResponse(
              response, 409, 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_ASSESSMENT_STALE',
              '대상 문서 AI 대화가 후보 조회 이후 변경되었습니다. 최신 문맥 상태를 다시 확인하세요.',
              { contextHealth },
            )
            const contextDecision = resolveAiConversationContextOverride(contextHealth, primaryResolution ? null : contextOverride)
            if (!contextDecision.allowed) return sendGroupDocumentInstructionResponse(
              response, 409, groupDocumentInstructionContextReasonCode(contextDecision.code),
              contextDecision.message,
              { contextHealth },
            )
            appliedContextOverride = contextDecision.contextOverride
            const recovered = aiConversationLinkFromAionUiConversation(conversation)
            selection = aiDelegationSelectionFromSource({
              ...recovered,
              ...linked,
              agent: linked.agent ?? recovered?.agent,
              model: recovered?.model ?? linked.model,
              mode: linked.mode ?? recovered?.mode,
              thoughtLevel: linked.thoughtLevel ?? recovered?.thoughtLevel,
              mcpServers: linked.mcpServers?.length ? linked.mcpServers : recovered?.mcpServers,
              skills: linked.skills?.length ? linked.skills : recovered?.skills,
              workspace: recovered?.workspace ?? linked.workspace,
            })
          } catch (shutdownError) {
            throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
            return sendGroupDocumentInstructionResponse(
              response, 503, 'GROUP_DOCUMENT_INSTRUCTION_CONVERSATION_UNAVAILABLE',
              '이어갈 대상 문서 AI 대화의 실행 환경을 확인하지 못했습니다.',
            )
          }
        } else {
          try {
            const previous = aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === primaryBeforeRequest)
            const sourceCard = primaryResolution?.requiresHandoff
              ? { ...targetCard, data: { ...targetCard.data, aiConversations: previous ? [previous] : [], aiConversationId: primaryBeforeRequest } } : targetCard
            selection = await delegationCreateSelection(sourceCard, body.newConversation, parentAttribution, targetHomeMachineId,
              { policyRule: aiPolicyRule, policy: aiPolicySnapshot })
          } catch (error) {
            if (String(error.reasonCode ?? '').startsWith('AI_DELEGATION_POLICY_')) {
              return sendGroupDocumentInstructionResponse(response, error.status,
                `GROUP_DOCUMENT_INSTRUCTION_${error.reasonCode.slice('AI_DELEGATION_'.length)}`, error.message)
            }
            return sendGroupDocumentInstructionResponse(
              response, 400, 'GROUP_DOCUMENT_INSTRUCTION_SELECTION_INVALID', error.message,
            )
          }
        }
        if (!selection) return sendGroupDocumentInstructionResponse(
          response, 409, 'GROUP_DOCUMENT_INSTRUCTION_SELECTION_UNRESOLVED',
          '대상 문서 루트 AI의 종류와 모델 정보를 확인하지 못했습니다.',
        )
        const resumeRuntimePolicy = delegationResumeRuntimePolicy(strategy, aiPolicyRule)
        applyDelegationRuntimeSelection(selection, resumeRuntimePolicy)
        const aiPolicyView = aiPolicyRequest ? aiDelegationPolicyView({
          request: aiPolicyRequest, cardLevel: aiPolicyCardLevel, rule: aiPolicyRule, selection, policy: aiPolicySnapshot, scope: aiPolicyTable.scope,
          adjustments: strategy === 'new' && aiPolicyRule ? aiDelegationPolicyAdjustments(body.newConversation, selection) : [],
          resumeConversion: primaryResolution?.strategy === 'new' ? { conversationId: primaryBeforeRequest, currentModelId: primaryResolution.currentModelId, expectedModelId: primaryResolution.expectedModelId } : null,
        }) : null
        if (strategy === 'new' && isAiDelegationModelBlocked(selection.model.id)) return sendGroupDocumentInstructionResponse(
          response, 409, 'GROUP_DOCUMENT_INSTRUCTION_MODEL_BLOCKED',
          `${blockedAiModelLabels()} 모델로 새 위임 대화를 만들지 않습니다. 사용 가능한 다른 모델을 newConversation에 명시하세요.`,
        )

        if ([...groupDocumentInstructions.values()].some((item) => item.state === 'queued' && item.rootHandoff
          && !item.rootHandoff.completedAt && item.targetMapId === targetMapId && item.targetCardId === targetCard.id)) {
          return sendGroupDocumentInstructionResponse(response, 409, 'GROUP_DOCUMENT_INSTRUCTION_HANDOFF_PENDING',
            '이 문서 루트의 담당 인계가 진행 중입니다. 기존 그룹 지시의 인계 상태를 확인한 뒤 추가 지시를 보내세요.')
        }
        const rootHandoff = primaryResolution?.requiresHandoff
          ? createRootHandoffPlan(id, targetMap, targetCard.id, primaryBeforeRequest, selection, aiPolicyView.revision) : null
        const now = new Date().toISOString()
        const replyTarget = {
          mode: requestedReplyTarget.mode,
          defaultConversationId: parentAttribution.conversationId,
          explicitConversationId: requestedReplyTarget.conversationId,
          effectiveConversationId: requestedReplyTarget.conversationId ?? parentAttribution.conversationId,
          evidence: requestedReplyTarget.evidence,
        }
        const storedInstruction = {
          id,
          requestSignature,
          groupId,
          groupProjectVersion,
          targetConversationRole,
          parentMapId,
          expectedPrimaryConversationId: primaryResolution?.strategy === 'resume' ? requestedConversationId : primaryBeforeRequest,
          ...(primaryResolution ? { primaryResolution } : {}),
          ...(aiPolicyRule ? { primaryPolicyModelId: aiPolicyRule.modelId } : {}),
          ...(rootHandoff ? { rootHandoff } : {}),
          parentCardId: parentCard.id,
          parentCardLabel: parentCard.data?.label ?? parentCard.id,
          parentConversationId: parentAttribution.conversationId,
          parentHomeMachineId: conversationHomeMachineId(parentAttribution.conversationId, parentAttribution),
          targetMapId,
          targetCardId: targetCard.id,
          targetCardLabel: targetCard.data?.label ?? targetCard.id,
          targetRevision,
          sourceRevision,
          targetHomeMachineId,
          requestedConversationId: strategy === 'resume' ? requestedConversationId : null,
          conversationAssessmentId: strategy === 'resume' ? conversationAssessmentId : null,
          ...(appliedContextOverride ? { contextOverride: { ...appliedContextOverride, appliedAt: now } } : {}),
          strategy,
          instructionType,
          approvalScope,
          instructionPreview: instructionText.replace(/\s+/g, ' ').slice(0, 240),
          instructionHash: createHash('sha256').update(instructionText).digest('hex'),
          approvalEvidencePreview: approvalEvidence.replace(/\s+/g, ' ').slice(0, 240),
          approvalEvidenceHash: createHash('sha256').update(approvalEvidence).digest('hex'),
          decisionReason,
          replyTarget,
          state: 'queued',
          reasonCode: 'GROUP_DOCUMENT_INSTRUCTION_QUEUED',
          message: '그룹 문서 지시 전문을 내구 대기열에 저장했으며 대상 문서 루트 AI에 전달을 시도합니다.',
          pendingInstruction: instructionText,
          pendingApprovalEvidence: approvalEvidence,
          pendingSelection: selection,
          ...(resumeRuntimePolicy ? { resumeRuntimePolicy } : {}),
          startedBy: parentAttribution.startedBy ?? user.id,
          createdAt: now,
          updatedAt: now,
        }
        // queued 상태를 공개하기 전에 전달 예약을 잡는다. 폴러가 먼저 같은 지시를
        // 소유한 채 이 요청의 state 잠금을 기다리는 역순 대기를 만들지 않는다.
        const delivered = await groupDocumentInstructionActions.run(id, async () => {
          // 기존 후보의 담당 변경과 지시 접수는 같은 저장 트랜잭션으로 확정한다.
          await withDocument(targetMapId, async () => {
            if (primaryResolution?.strategy === 'resume') {
              const updated = await saveMap(targetMapId, {
                nodes: targetMap.nodes.map((node) => node.id === targetCard.id ? { ...node, data: { ...node.data, aiPrimaryConversationId: requestedConversationId } } : node),
                edges: targetMap.edges,
              }, user, targetMap.title, targetMap.color, 'content', { expectedVersion: targetMap.version })
              storedInstruction.targetRevision = updated.version
              broadcastEvent({ type: 'ai-conversation-linked', mapId: targetMapId, nodeId: targetCard.id,
                conversationId: requestedConversationId, sourceClientId: null, updatedAt: updated.updatedAt, updatedBy: publicUser(user) })
            }
            storageChanges.onRollback(() => groupDocumentInstructions.delete(id))
            groupDocumentInstructions.set(id, storedInstruction)
            await persistGroupDocumentInstructions()
            broadcastEvent({ type: 'group-document-instruction-changed', instruction: groupDocumentInstructionPublicView(storedInstruction) })
          })
          return runGroupDocumentInstructionDispatch(storedInstruction, user)
        })
        const reason = groupDocumentInstructionReason(delivered)
        return sendGroupDocumentInstructionResponse(
          response, delivered.state === 'failed' || delivered.state === 'expired' ? 409 : 202,
          reason.reasonCode,
          reason.message,
          { instruction: groupDocumentInstructionPublicView(delivered, { includeContent: true }), repeated: false,
            targetHomeMachineId, targetMachineSource,
            ...(aiPolicyView ? { aiPolicy: { ...aiPolicyView, ...(primaryResolution ? { primaryResolution } : {}) } } : {}) },
        )
      })
    }

    if (aiDelegationsRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 위임 목록을 확인할 수 있습니다.' })
      const mapId = decodeURIComponent(aiDelegationsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '문서 ID가 올바르지 않습니다.' })
      const parentCardId = String(url.searchParams.get('parentCardId') ?? '').trim()
      const targetCardId = String(url.searchParams.get('targetCardId') ?? '').trim()
      const delegationId = String(url.searchParams.get('delegationId') ?? '').trim()
      const listed = [...aiDelegations.values()]
        .filter((delegation) => (delegation.mapId === mapId || delegation.parentMapId === mapId)
          && (!parentCardId || delegation.parentCardId === parentCardId)
          && (!targetCardId || delegation.targetCardId === targetCardId)
          && (!delegationId || delegation.id === delegationId))
        .sort((first, second) => String(second.createdAt).localeCompare(String(first.createdAt)))
      const maps = new Map(await Promise.all([...new Set(listed.map(item => item.mapId))]
        .map(async id => [id, await readMapProjection(id, {}, ({ map }) => ({ nodes: map.nodes.map((node) => ({
          id: node.id, data: { label: node.data.label, isWork: node.data.isWork, status: node.data.status, progress: node.data.progress },
        })) }))])))
      const delegations = listed.map(item => withDelegationTaskCompletion(
        delegationPublicView(item, url.searchParams.get('includeResult') === 'true', {
          includeFullResult: url.searchParams.get('includeFullResult') === 'true',
        }), maps.get(item.mapId)))
      // 위임 한 건을 지정하면 그 위임을 요청했거나 그 위임으로 재접수가 확인된 접수 실패만 둔다.
      const requestFailures = aiDelegationRequestFailures.list({ mapId, parentCardId, targetCardId, delegations: aiDelegations })
        .filter(item => !delegationId || item.requestedDelegationId === delegationId || item.resolvedByDelegationId === delegationId).map(item => {
        const targetCardLabel = maps.get(item.mapId)?.nodes.find(node => node.id === item.targetCardId)?.data?.label ?? item.targetCardLabel
        return { ...item, targetCardLabel, retryVerification: { ...item.retryVerification,
          replacement: item.retryVerification.replacement ? { ...item.retryVerification.replacement, targetCardLabel } : null } }
      })
      const body = { mapId, delegations, requestFailures }
      const serialized = JSON.stringify(body)
      const etag = `"${createHash('sha256').update(JSON.stringify([user.id, user.role, user.active])).update(serialized).digest('hex')}"`
      if (request.headers['if-none-match'] === etag) {
        response.writeHead(304, { ETag: etag, 'Cache-Control': 'private, no-cache' }); return response.end()
      }
      response.writeHead(200, { ETag: etag, 'Cache-Control': 'private, no-cache', 'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' })
      return response.end(serialized)
    }

    if (aiDelegationsRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendAiDelegationResponse(
        response, 403, 'AI_DELEGATION_EDITOR_REQUIRED', '편집자만 AI 작업을 위임할 수 있습니다.',
      )
      const parentMapId = decodeURIComponent(aiDelegationsRoute[1])
      const requestScope = integrationRequestScope(request)
      const source = delegationSourceForRequest(requestScope, parentMapId)
      if (!isValidMapId(parentMapId) || !source) {
        if (requestScope.conversationId) {
          return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_ORIGIN_NOT_FOUND',
            '현재 AionUi 대화가 시작된 MindNProgress 카드를 확인할 수 없습니다. 카드의 AI 대화 연결 상태를 확인해 주세요.', {
            code: 'AI_DELEGATION_ORIGIN_NOT_FOUND',
            conversationId: requestScope.conversationId,
          })
        }
        return sendAiDelegationResponse(
          response, 400, 'AI_DELEGATION_SCOPE_REQUIRED', '현재 상위 카드의 문서와 카드 범위가 필요합니다.',
        )
      }
      if (source.conversationId) assertConversationOwner(user, source.conversationId)
      const body = await readJsonBody(request)
      const mapId = body.targetMapId === undefined ? parentMapId : String(body.targetMapId)
      if (!isValidMapId(mapId)) return sendAiDelegationResponse(
        response, 400, 'AI_DELEGATION_TARGET_MAP_INVALID', '올바르지 않은 대상 문서 ID입니다.',
      )
      const crossDocument = mapId !== parentMapId
      if (crossDocument && !allowLegacyGroupDelegationCreation) return sendAiDelegationResponse(
        response,
        409,
        'AI_DELEGATION_CROSS_DOCUMENT_REPLACED',
        '새 교차 문서 AI 위임은 지원하지 않습니다. 그룹 총괄 문서 AI는 대상 문서 루트 AI에 그룹 문서 지시 전문을 전달해야 합니다.',
        {
          instructionTool: 'mindnprogress_send_group_document_instruction',
          targetMapId: mapId,
        },
      )
      const runDelegation = async () => {
      const id = String(body.idempotencyKey ?? '').trim()
      const targetCardId = String(body.targetCardId ?? '').trim()
      // 규칙에 맞는 담당을 재사용하고, 일치 후보가 없을 때만 새 대화로 바꾼다.
      let strategy = String(body.strategy ?? '').trim()
      const conversationId = String(body.conversationId ?? '').trim()
      let conversationAssessmentId = String(body.conversationAssessmentId ?? '').trim()
      const contextOverride = requestedAiConversationContextOverride(body)
      const instruction = String(body.instruction ?? '').trim()
      const decisionReason = String(body.decisionReason ?? '').trim()
      const taskSummary = body.taskSummary === undefined ? '' : body.taskSummary
      const workspacePoolId = body.workspacePoolId
      const sourceRevision = Number(body.sourceRevision)
      if (!isValidAiDelegationId(id)
        || !targetCardId || targetCardId.length > 120
        || !['resume', 'new'].includes(strategy)
        || (conversationAssessmentId && !/^[a-f0-9]{64}$/.test(conversationAssessmentId))
        || contextOverride === undefined || (contextOverride && strategy !== 'resume')
        || !instruction || instruction.length > 100_000
        || !decisionReason || decisionReason.length > 1_000
        || typeof taskSummary !== 'string' || taskSummary.length > 240
        || (workspacePoolId !== undefined && (typeof workspacePoolId !== 'string'
          || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(workspacePoolId)))
        || !Number.isInteger(sourceRevision) || sourceRevision < 1) {
        return sendAiDelegationResponse(
          response, 400, 'AI_DELEGATION_REQUEST_INVALID', 'AI 작업 위임 값이 올바르지 않습니다.',
        )
      }
      if (workspacePoolId && body.newConversation?.workspace !== undefined) return sendAiDelegationResponse(
        response, 400, 'AI_WORKSPACE_POOL_PATH_CONFLICT',
        'workspacePoolId를 지정할 때는 newConversation.workspace를 생략하세요. 서버가 풀의 worker를 배정합니다.')
      if (workspacePoolId && crossDocument) return sendAiDelegationResponse(
        response, 400, 'AI_WORKSPACE_POOL_SCOPE_MISMATCH',
        '문서 간 조정 대화에는 worker 풀을 배정하지 않습니다. 해당 문서의 하위 카드에 위임하세요.')
      // 기존 ID의 재요청은 그대로 받고, 새 ID만 서브 머신 Runner가 허용하는 문자로 제한한다.
      if (!isNewAiDelegationIdAllowed(id) && !aiDelegations.has(id) && !aiRequestReceipts.has(id)) {
        return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_ID_UNSUPPORTED',
          `새 위임 idempotencyKey는 ${RUNNER_SAFE_ID_RULE}해야 합니다. 콜론 등 다른 문자가 있으면 서브 머신 Runner가 실행 상태 조회와 완료 처리를 거부합니다.`)
      }
      let aiPolicyRequest = null
      try {
        aiPolicyRequest = parseAiDelegationPolicyRequest(body)
      } catch (error) {
        return sendAiDelegationResponse(response, error.status, error.reasonCode, error.message)
      }
      if (aiPolicyRequest?.override && strategy === 'new'
        && !(String(body.newConversation?.agentId ?? '').trim() && String(body.newConversation?.modelId ?? '').trim())) {
        return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_POLICY_REQUEST_INVALID',
          'aiPolicyOverride로 위임 규칙과 다른 설정을 쓰려면 사용자가 지정한 agentId·modelId를 newConversation에 함께 전달하세요.')
      }
      // 담당 머신 이동은 사용자가 이번 위임에서 카드 작업을 다른 머신으로 옮기기로 한 경우만 쓴다(2026-11-30 결정).
      const primaryMachineChangeEvidence = body.primaryMachineChange === undefined ? null
        : typeof body.primaryMachineChange?.evidence === 'string' ? body.primaryMachineChange.evidence.trim() : ''
      if (primaryMachineChangeEvidence !== null) {
        if (!primaryMachineChangeEvidence || primaryMachineChangeEvidence.length > 1_000) return sendAiDelegationResponse(response, 400,
          'AI_DELEGATION_REQUEST_INVALID', 'primaryMachineChange.evidence에는 담당 머신 이동을 정한 사용자 발언을 1,000자 이내로 적으세요.')
        if (strategy !== 'new' || !(String(body.machineId ?? '').trim() || workspacePoolId)) return sendAiDelegationResponse(response, 400,
          'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_INVALID', '담당 머신 이동은 strategy=new와 옮길 실행 머신(machineId 또는 workspacePoolId)을 함께 지정해야 합니다.')
        if (crossDocument || aiPolicyRequest?.override || !aiPolicyRequest) return sendAiDelegationResponse(response, 400,
          'AI_DELEGATION_PRIMARY_MACHINE_CHANGE_INVALID', '담당 머신 이동은 같은 문서의 하위 카드 위임에서 workType과 함께 쓰며, aiPolicyOverride와 함께 쓸 수 없습니다.')
      }

      const parentHomeMachineId = conversationHomeMachineId(source.conversationId, source)
      if (strategy === 'resume' && (body.newConversation?.claudeAccountId !== undefined || body.newConversation?.claudeAccountNumber !== undefined)) {
        return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_CLAUDE_ACCOUNT_REQUIRES_NEW',
          '기존 대화의 Claude 계정은 변경할 수 없습니다. 지정한 계정을 사용하려면 strategy=new로 새 대화를 요청하세요.')
      }
      const requestContext = { requestId: `request-${randomUUID()}`, delegationId: id, mapId, parentMapId,
        parentCardId: source.cardId, parentConversationId: source.conversationId,
        targetCardId, parentHomeMachineId, strategy, instruction, taskSummary, requestedConversationId: conversationId, dispatchStarted: false }
      aiDelegationRequestContexts.set(response, requestContext)
      let targetHomeMachineId
      try {
        if (strategy === 'resume' && conversationId) {
          assertConversationOwner(user, conversationId)
          targetHomeMachineId = conversationHomeMachineId(conversationId)
          requestContext.targetMachineSource = 'existing-conversation'
          const requestedResumeMachineId = String(body.machineId ?? '').trim()
          const normalizedResumeMachineId = normalizeMachineId(requestedResumeMachineId)
          if (requestedResumeMachineId && !normalizedResumeMachineId) {
            throw new SubMachinePayloadError('실행 머신 ID가 올바르지 않습니다.')
          }
          if (normalizedResumeMachineId && normalizedResumeMachineId !== targetHomeMachineId) {
            return sendAiDelegationResponse(response, 409, 'AI_CONVERSATION_MACHINE_MISMATCH',
              '기존 대화는 생성된 머신에서만 이어갈 수 있습니다.', {
              code: 'AI_CONVERSATION_MACHINE_MISMATCH',
              homeMachineId: targetHomeMachineId,
            })
          }
          resolveTargetMachineForUser(user, targetHomeMachineId)
        } else {
          // 서브 머신 AI가 machineId를 생략하면 같은 서브 머신에 새 대화를 만든다(메인 머신 대화는 기존처럼 편집자 기본 머신).
          const newMachine = resolveNewConversationMachine(user, { requestedMachineId: body.machineId, requesterMachineId: parentHomeMachineId })
          targetHomeMachineId = newMachine.machineId
          requestContext.targetMachineSource = newMachine.machineSource
        }
      } catch (error) {
        if (error instanceof SubMachinePayloadError) return sendAiDelegationResponse(
          response, 400, 'AI_DELEGATION_MACHINE_INVALID', error.message,
        )
        throw error
      }
      requestContext.targetHomeMachineId = targetHomeMachineId
      const requestedPoolMachineId = workspacePoolId ? targetHomeMachineId : null
      if (!await aionCoreSupportsExplicitCompletionAfterInterruption(targetHomeMachineId)) {
        const message = `${machineLabel(targetHomeMachineId)}의 AionCore가 중단 후 명시적 완료 신호를 지원하지 않습니다. AionCore를 최신 빌드로 재기동해 주세요.`
        return sendAiDelegationResponse(response, 503, 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE', message, {
          code: 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE',
        })
      }

      const requestSignature = createAiDelegationRequestSignature({
        mapId,
        ...(crossDocument ? { parentMapId, targetRevision: body.targetRevision } : {}),
        parentCardId: source.cardId,
        targetCardId,
        strategy,
        conversationId,
        machineId: targetHomeMachineId === machineRegistry.mainMachineId ? null : targetHomeMachineId,
        workspacePoolId,
        instruction,
        decisionReason,
        sourceRevision,
        newConversation: body.newConversation,
        contextOverride,
        aiPolicy: aiDelegationPolicySignature(aiPolicyRequest),
        primaryMachineChange: primaryMachineChangeEvidence,
      })
      const existingDelegation = aiDelegations.get(id)
      const completedReceipt = aiRequestReceipts.get(id)
      if (!existingDelegation && completedReceipt) {
        if (completedReceipt.requestSignature !== requestSignature) return sendAiDelegationResponse(response, 409,
          'AI_DELEGATION_IDEMPOTENCY_CONFLICT', '완료된 요청 ID를 다른 위임에 사용할 수 없습니다.')
        return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REPEATED',
          '이미 완료된 위임입니다. 유예기간이 지난 상세 이력은 삭제됐으며 작업을 다시 실행하지 않았습니다.', {
            delegation: { id, mapId: completedReceipt.mapId, state: 'completed', displayState: 'completed',
              workCompleted: true, reportStatus: 'received', reportPending: false, historyDeleted: true },
            repeated: true, executionRequested: false,
          })
      }
      requestContext.requestSignature = requestSignature
      try {
        requestContext.retryOfRequestId = aiDelegationRequestFailures.validateRetry(requestContext, body.retryOfRequestId, aiDelegations)
      } catch (error) {
        if (error.reasonCode === 'AI_DELEGATION_RETRY_ALREADY_ACCEPTED' && aiDelegations.has(error.delegationId)) {
          return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REPEATED', error.message,
            { delegation: delegationPublicView(aiDelegations.get(error.delegationId)), repeated: true })
        }
        return sendAiDelegationResponse(response, error.status, error.reasonCode, error.message)
      }
      if (existingDelegation) {
        if (existingDelegation.requestSignature !== requestSignature) {
          return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_IDEMPOTENCY_CONFLICT',
            '같은 idempotencyKey가 다른 AI 위임 요청에 사용되었습니다.')
        }
        return sendAiDelegationResponse(response, 200, 'AI_DELEGATION_REPEATED',
          '같은 위임 요청이 이미 접수되어 기존 상태를 반환했습니다. 작업을 다시 실행하지 않았습니다.', {
            delegation: delegationPublicView(existingDelegation), repeated: true,
          })
      }

      const map = await readMap(mapId)
      const parentMap = crossDocument ? await readMap(parentMapId) : map
      const parentCard = parentMap?.nodes.find((node) => node.id === source.cardId)
      const targetCard = map?.nodes.find((node) => node.id === targetCardId)
      if (!map || map.trashedAt || !parentMap || parentMap.trashedAt || !parentCard || !targetCard) {
        return sendAiDelegationResponse(response, 404, 'AI_DELEGATION_CARD_NOT_FOUND',
          '상위 카드 또는 위임 대상 카드를 찾을 수 없습니다.')
      }
      const parentAttribution = delegationParentAttribution(request, source, parentCard, user)
      requestContext.parentCardLabel = parentCard.data?.label ?? parentCard.id
      requestContext.targetCardLabel = targetCard.data?.label ?? targetCard.id
      if (!parentAttribution?.conversationId
        || (source.conversationId && !isAiConversationLinked(parentCard.data, source.conversationId))) {
        return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_ORIGIN_LINK_MISSING',
          '현재 AI 대화와 대화가 시작된 카드의 연결을 확인할 수 없습니다.', {
          code: 'AI_DELEGATION_ORIGIN_LINK_MISSING',
          conversationId: source.conversationId,
          sourceCardId: source.cardId,
        })
      }
      const groupId = crossDocument ? await groupProjects.authorizeDelegation(parentMap, parentCard.id, map, targetCard.id) : null
      if (crossDocument ? !groupId : !isHierarchyDescendant(map, parentCard.id, targetCard.id)) {
        const message = crossDocument
            ? '문서 간 위임은 등록된 그룹 총괄 문서의 루트에서 같은 그룹에 속한 다른 문서의 원본 루트에만 할 수 있습니다.'
            : `위임 기준 카드 "${parentCard.data?.label ?? parentCard.id}"(${parentCard.id})의 계층상 하위 카드에만 AI 작업을 위임할 수 있습니다. 대상은 "${targetCard.data?.label ?? targetCard.id}"(${targetCard.id})입니다.`
        return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_TARGET_OUTSIDE_SOURCE', message, {
          code: 'AI_DELEGATION_TARGET_OUTSIDE_SOURCE',
          sourceCardId: parentCard.id,
          targetCardId: targetCard.id,
        })
      }
      const groupScope = groupId ? { groupId, parentMapId, targetRevision: body.targetRevision, coordinationOnly: true, groupProjectVersion: (await groupProjects.context(groupId)).project.version } : {}
      if (crossDocument && !Number.isInteger(body.targetRevision)) return sendAiDelegationResponse(
        response, 400, 'AI_DELEGATION_TARGET_REVISION_REQUIRED', '대상 문서의 최신 targetRevision이 필요합니다.',
      )
      const targetVersionMismatch = crossDocument && body.targetRevision !== map.version
      if (parentMap.version !== sourceRevision || targetVersionMismatch) {
        let recoveredDispatch = null
        try {
          const candidate = await fetchAionUiOn(targetHomeMachineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(id)}`)
          const recoveredConversationId = String(candidate?.conversationId ?? '').trim()
          const linkedToTarget = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(recoveredConversationId)
            && isAiConversationLinked(targetCard.data, recoveredConversationId)
          if (linkedToTarget && (strategy === 'new' || recoveredConversationId === conversationId)) {
            recoveredDispatch = candidate
          }
        } catch (shutdownError) {
          throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
          // AionCore에도 실행 기록이 없으면 일반적인 문서 버전 충돌로 처리합니다.
        }
        if (recoveredDispatch) {
          const now = new Date().toISOString()
          const targetConversationId = String(recoveredDispatch.conversationId).trim()
          let recoveredWorkspaceLease = recoveredDispatch.workspaceLease ?? null
          let workspaceRecoveryError = null
          if (recoveredWorkspaceLease?.leaseId) {
            try {
              recoveredWorkspaceLease = await workspacePoolManager.reuseLease(recoveredWorkspaceLease.leaseId, {
                mapId,
                cardId: targetCard.id,
                conversationId: targetConversationId,
              })
            } catch (error) {
              workspaceRecoveryError = error?.message ?? String(error)
              await workspacePoolManager.quarantine(
                recoveredWorkspaceLease.leaseId,
                `AionCore에 남은 위임의 실제 작업공간 lease를 복구하지 못했습니다: ${workspaceRecoveryError}`,
              )
            }
          }
          const delegation = {
            id,
            requestSignature,
            ...(requestContext.retryOfRequestId ? { retryOfRequestId: requestContext.retryOfRequestId } : {}),
            mapId,
            ...groupScope,
            parentCardId: parentCard.id,
            parentCardLabel: parentCard.data?.label ?? parentCard.id,
            targetCardId: targetCard.id,
            targetCardLabel: targetCard.data?.label ?? targetCard.id,
            parentConversationId: parentAttribution.conversationId,
            parentHomeMachineId,
            targetConversationId,
            targetHomeMachineId,
            childOperationId: id,
            strategy,
            decisionReason,
            sourceRevision,
            instructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
            instructionHash: createHash('sha256').update(instruction).digest('hex'),
            ...(workspaceRecoveryError
              ? {
                  state: 'recovery-required',
                  childStatus: 'interrupted-by-workspace-conflict',
                  childTurnId: recoveredDispatch.turnId ?? null,
                  childError: `AionCore에 남은 위임의 실제 작업공간 lease를 복구하지 못했습니다: ${workspaceRecoveryError}`,
                  recoveryRequiredAt: now,
                }
              : initialAiDelegationRuntime(recoveredDispatch, now)),
            workspaceLease: recoveredWorkspaceLease,
            workspaceError: workspaceRecoveryError,
            linkError: null,
            startedBy: parentAttribution.startedBy ?? user.id,
            createdAt: now,
            updatedAt: now,
            recoveredAt: now,
          }
          aiDelegations.set(id, delegation)
          await persistAiDelegations()
          const recoveredDelegation = ['completed', 'failed'].includes(delegation.childStatus)
            ? await captureAiDelegationChildResult(delegation)
            : delegation
          broadcastAiDelegationChange(recoveredDelegation)
          return sendAiDelegationResponse(response, 202, 'AI_DELEGATION_RECOVERED',
            '이미 AionCore에 전달된 위임을 복구해 기존 실행 상태를 반환했습니다. 작업을 다시 실행하지 않았습니다.', {
            delegation: delegationPublicView(recoveredDelegation),
            mapVersion: map.version,
            repeated: true,
            recovered: true,
          })
        }
        const currentVersion = targetVersionMismatch ? map.version : parentMap.version
        return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_VERSION_CONFLICT',
          `문서가 변경되었습니다. 최신 버전 ${currentVersion}을 다시 확인해 주세요.`, { currentVersion })
      }
      let selection = null
      let targetConversationId = conversationId
      let appliedContextOverride = null
      // 문서 루트만 상위 카드 규칙을 쓰고, 하위에 다시 위임하는 중간 카드는 하위 카드 규칙을 쓴다.
      // 서브 머신 전용 규칙이 있으면 실행할 머신의 표를 쓴다(없으면 기본 표). 담당 선택이 규칙을 먼저 쓰므로,
      // 담당이 있으면 담당 머신의 표로 판단하고 담당 머신 이동이나 담당이 없는 카드는 요청한 머신의 표를 쓴다.
      const policyPrimaryLink = aiConversationLinksFromData(targetCard.data)
        .find((link) => link.conversationId === primaryAiConversationIdFromData(targetCard.data))
      const aiPolicyTable = aiDelegationPolicies.forMachine(primaryMachineChangeEvidence || !policyPrimaryLink
        ? targetHomeMachineId : conversationHomeMachineId(policyPrimaryLink.conversationId, policyPrimaryLink))
      const aiPolicySnapshot = aiPolicyTable.policy
      const aiPolicyCardLevel = aiPolicyRequest ? aiDelegationCardLevel(targetCard.id, documentRoot(map)?.id) : null
      const aiPolicyRule = aiPolicyRequest && !aiPolicyRequest.override
        ? resolveAiDelegationPolicyRule(aiPolicyRequest, aiPolicyCardLevel, aiPolicySnapshot) : null
      let aiPolicyResumeConversion = null
      let primarySelection = null
      let primaryTargetChanged = false
      // 중단된 같은 위임의 재개는 원래 대화에서 마저 끝내야 하므로 바꾸지 않는다.
      const interruptedResume = strategy === 'resume' && activeAiDelegationsForConversation(aiDelegations.values(), {
        mapId, targetCardId: targetCard.id, targetConversationId, excludeId: id,
      }).some((delegation) => delegation.state === 'waiting-child-resume')
      if (aiPolicyRule && !interruptedResume) {
        const readCandidateModel = async (link) => {
          assertConversationOwner(user, link.conversationId, link)
          resolveTargetMachineForUser(user, conversationHomeMachineId(link.conversationId, link))
          let conversation
          try { conversation = await fetchAiConversationRuntime(link.conversationId, link) }
          catch (error) { if (error.status === 404) return null; throw error }
          const modelId = String(conversation?.extra?.current_model_id ?? '').trim()
            || aiConversationLinkFromAionUiConversation(conversation)?.model?.id || link.model?.id
          if (!modelId) throw new Error('후보 대화의 모델을 확인하지 못했습니다.')
          return { modelId, backend: conversation?.extra?.backend }
        }
        try {
          const machineChangeSelection = primaryMachineChangeEvidence
            ? await resolveAiDelegationMachineChange(targetCard.data, aiPolicyRule, readCandidateModel, {
              targetMachineId: targetHomeMachineId, homeMachineOf: (link) => conversationHomeMachineId(link.conversationId, link), strategy, conversationId })
            : null
          primarySelection = machineChangeSelection
            ?? await resolveAiDelegationPrimary(targetCard.data, aiPolicyRule, readCandidateModel, { strategy, conversationId })
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendAiDelegationResponse(response, error.reasonCode ? error.status : 503,
            error.reasonCode ?? 'AI_DELEGATION_PRIMARY_LOOKUP_UNAVAILABLE',
            error.reasonCode ? error.message : '규칙에 맞는 담당 후보를 확인하지 못했습니다. 후보 없음으로 판단해 새 대화를 만들지 않았습니다.')
        }
        if (primarySelection.machineChange) {
          const blocked = await primaryMachineChangeBlocker({ mapId, targetCard, machineChange: primarySelection.machineChange })
          if (blocked) return sendAiDelegationResponse(response, blocked.status, blocked.reasonCode, blocked.message, blocked.payload)
          primarySelection.machineChange.evidence = primaryMachineChangeEvidence
        }
        primaryTargetChanged = strategy !== primarySelection.strategy || targetConversationId !== (primarySelection.conversationId ?? '')
        if (strategy === 'resume' && primarySelection.strategy === 'new') aiPolicyResumeConversion = {
          conversationId, currentModelId: primarySelection.resolution?.currentModelId, expectedModelId: aiPolicyRule.modelId,
        }
        strategy = primarySelection.strategy
        targetConversationId = primarySelection.conversationId ?? ''
        if (primaryTargetChanged) conversationAssessmentId = ''
        if (strategy === 'resume') {
          const chosenLink = aiConversationLinksFromData(targetCard.data).find((link) => link.conversationId === targetConversationId)
          assertConversationOwner(user, targetConversationId, chosenLink)
          targetHomeMachineId = resolveTargetMachineForUser(user, conversationHomeMachineId(targetConversationId, chosenLink)).machineId
          requestContext.targetMachineSource = 'existing-conversation'
          if (!await aionCoreSupportsExplicitCompletionAfterInterruption(targetHomeMachineId)) return sendAiDelegationResponse(
            response, 503, 'AIONCORE_EXPLICIT_COMPLETION_UNAVAILABLE', '담당 대화 머신의 AionCore를 최신 빌드로 재기동해 주세요.')
        } else if (aiPolicyResumeConversion) {
          // 이어 가려던 대화가 규칙 모델과 달라 새 대화로 바꿨다. 그 대화의 머신(요청이 고른 머신)에 만든다.
          requestContext.targetMachineSource = 'resume-target-machine'
        }
        // 실패 후 재접수는 자동 선택 전의 요청 전략·대화를 기준으로 확인한다.
        requestContext.targetHomeMachineId = targetHomeMachineId
      }
      if (strategy === 'resume') {
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(targetConversationId)
          || !isAiConversationLinked(targetCard.data, targetConversationId)) {
          return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_RESUME_CONVERSATION_INVALID',
            '이어갈 대화는 대상 카드에 연결된 conversationId여야 합니다.')
        }
        const resumesInterruptedDelegation = activeAiDelegationsForConversation(aiDelegations.values(), {
          mapId,
          targetCardId: targetCard.id,
          targetConversationId,
          excludeId: id,
        }).some((delegation) => delegation.state === 'waiting-child-resume')
        const linked = aiConversationLinksFromData(targetCard.data)
          .find((candidate) => candidate.conversationId === targetConversationId)
        try {
          const conversation = await fetchAiConversationRuntime(targetConversationId, linked)
          const runtime = normalizeAiConversationRuntime(targetConversationId, conversation)
          if (runtime.state !== 'idle') {
            return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_CONVERSATION_BUSY',
              `대화가 ${runtime.state} 상태이므로 지금 이어갈 수 없습니다.`, { runtime })
          }
          if (!resumesInterruptedDelegation) {
            const currentModelId = conversation?.extra?.current_model_id || aiConversationLinkFromAionUiConversation(conversation)?.model?.id || linked?.model?.id
            if (primarySelection && !delegationRuntimeCandidateMatches(
              delegationResumeRuntimePolicy('resume', aiPolicyRule), currentModelId, conversation?.extra?.backend)) return sendAiDelegationResponse(
              response, 409, 'AI_DELEGATION_PRIMARY_MODEL_CHANGED', '담당 후보의 모델이 변경되었습니다. 최신 후보를 확인해 다시 요청하세요.')
            const contextHealth = await inspectAiConversationContextHealth(targetConversationId, conversation, targetHomeMachineId, {}, linked?.model?.id)
            if (primaryTargetChanged) conversationAssessmentId = contextHealth.assessmentId
            if (!conversationAssessmentId) {
              return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_CONVERSATION_ASSESSMENT_REQUIRED',
                '일반적인 기존 대화 이어가기는 최신 문맥 상태 평가가 필요합니다. 대화 후보를 다시 조회해 assessmentId를 전달하세요.', {
                contextHealth,
              })
            }
            if (conversationAssessmentId !== contextHealth.assessmentId) {
              return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_CONVERSATION_ASSESSMENT_STALE',
                '대화 내용이나 문맥 상태가 후보 조회 이후 변경되었습니다. 최신 후보 평가를 다시 확인하세요.', {
                contextHealth,
              })
            }
            const contextDecision = resolveAiConversationContextOverride(contextHealth, primaryTargetChanged ? null : contextOverride)
            if (!contextDecision.allowed) {
              return sendAiDelegationResponse(response, 409, aiDelegationContextReasonCode(contextDecision.code),
                contextDecision.message, { contextHealth })
            }
            appliedContextOverride = contextDecision.contextOverride
          }
          const recovered = aiConversationLinkFromAionUiConversation(conversation)
          selection = aiDelegationSelectionFromSource({
            ...recovered,
            ...linked,
            agent: recovered?.agent ?? linked?.agent,
            model: recovered?.model ?? linked?.model,
            mode: linked?.mode ?? recovered?.mode,
            thoughtLevel: linked?.thoughtLevel ?? recovered?.thoughtLevel,
            skills: linked?.skills?.length ? linked.skills : recovered?.skills,
            mcpServers: linked?.mcpServers?.length ? linked.mcpServers : recovered?.mcpServers,
            workspace: recovered?.workspace ?? linked?.workspace,
          })
        } catch (shutdownError) {
          throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
          return sendAiDelegationResponse(response, 503, 'AI_DELEGATION_CONVERSATION_RUNTIME_UNAVAILABLE',
            '이어갈 AionUi 대화 상태를 확인하지 못했습니다.')
        }
      } else {
        try {
          selection = await delegationCreateSelection(targetCard, body.newConversation, parentAttribution, targetHomeMachineId,
            { policyRule: aiPolicyRule, policy: aiPolicySnapshot })
        } catch (error) {
          if (String(error.reasonCode ?? '').startsWith('AI_DELEGATION_POLICY_')) {
            return sendAiDelegationResponse(response, error.status, error.reasonCode, error.message)
          }
          return sendAiDelegationResponse(response, 400, 'AI_DELEGATION_SELECTION_INVALID', error.message)
        }
      }
      if (!selection) return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_SELECTION_UNRESOLVED',
        '위임 대화의 AI 종류와 모델 정보를 확인하지 못했습니다.')
      const resumeRuntimePolicy = delegationResumeRuntimePolicy(strategy, aiPolicyRule, interruptedResume)
      applyDelegationRuntimeSelection(selection, resumeRuntimePolicy)
      if (aiPolicyRequest) requestContext.aiPolicy = aiDelegationPolicyView({
        request: aiPolicyRequest, cardLevel: aiPolicyCardLevel, rule: aiPolicyRule, selection, policy: aiPolicySnapshot, scope: aiPolicyTable.scope,
        adjustments: strategy === 'new' && aiPolicyRule ? aiDelegationPolicyAdjustments(body.newConversation, selection) : [],
        resumeConversion: aiPolicyResumeConversion,
      })
      if (primarySelection) requestContext.aiPolicy.primaryResolution = primarySelection
      if (primarySelection?.machineChange && requestContext.aiPolicy) {
        const { previousConversationId, previousMachineId, targetMachineId } = primarySelection.machineChange
        requestContext.aiPolicy.message = [requestContext.aiPolicy.message,
          `담당을 ${machineLabel(previousMachineId)}의 ${previousConversationId}에서 ${machineLabel(targetMachineId)}로 옮깁니다. 실행이 확인되면 새 담당으로 저장하며, 이전 담당의 맥락은 이어지지 않습니다.`]
          .filter(Boolean).join(' ')
      }
      if (strategy === 'new' && isAiDelegationModelBlocked(selection.model.id)) return sendAiDelegationResponse(
        response, 409, 'AI_DELEGATION_MODEL_BLOCKED',
        `${blockedAiModelLabels()} 모델로 새 위임 대화를 만들지 않습니다. 사용 가능한 다른 모델을 newConversation에 명시하세요.`,
      )

      let resumedDelegation = null
      if (crossDocument && strategy === 'new') {
        const activeTarget = [...aiDelegations.values()].find((item) => item.mapId === mapId && item.targetCardId === targetCard.id && !aiDelegationIsTerminal(item))
        if (activeTarget) return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_ALREADY_ACTIVE',
          '이 문서 루트에 아직 끝나지 않은 위임이 있습니다. 기존 위임을 확인하세요.', {
            code: 'AI_DELEGATION_ALREADY_ACTIVE', delegation: delegationPublicView(activeTarget),
          })
        const workStates = await aiConversationWorkStates(mapId, [targetCard.id])
        if (workStates?.cards.some((card) => !['idle', 'unlinked'].includes(card.state))) return sendAiDelegationResponse(
          response, 409, 'AI_DELEGATION_TARGET_BUSY',
          '문서 루트의 AI가 작업 중이거나 상태를 확인할 수 없습니다. 기존 대화를 먼저 확인하세요.',
        )
      }
      if (strategy === 'resume') {
        const activeDelegations = activeAiDelegationsForConversation(aiDelegations.values(), {
          mapId,
          targetCardId: targetCard.id,
          targetConversationId,
          excludeId: id,
        })
        let parentTurnId = null
        if (activeDelegations.some((delegation) => delegation.state === 'waking-parent')) {
          try {
            const parentConversation = await fetchAiConversationRuntime(parentAttribution.conversationId)
            const parentRuntime = normalizeAiConversationRuntime(parentAttribution.conversationId, parentConversation)
            if (parentRuntime.state === 'running') parentTurnId = parentRuntime.turnId
          } catch (shutdownError) {
            throwIfRuntimeStopping(shutdownError, runtimeLifecycle.signal)
            // 상위 대화의 현재 turn을 확증하지 못하면 기존 위임을 그대로 활성 상태로 취급합니다.
          }
        }
        const blockingDelegations = activeDelegations.filter((delegation) => aiDelegationBlocksResume(delegation, {
          parentConversationId: parentAttribution.conversationId,
          parentTurnId,
        }))
        const nonResumable = blockingDelegations.find((delegation) => delegation.state !== 'waiting-child-resume')
        if (nonResumable) {
          return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_ALREADY_ACTIVE',
            '같은 카드와 AI 대화에 아직 끝나지 않은 위임이 있습니다.', {
            code: 'AI_DELEGATION_ALREADY_ACTIVE',
            delegation: delegationPublicView(nonResumable),
          })
        }
        if (blockingDelegations.length > 1) {
          return sendAiDelegationResponse(response, 409, 'AI_DELEGATION_RESUME_AMBIGUOUS',
            '같은 카드와 AI 대화에 재개 대기 중인 위임이 여러 개 있어 자동으로 선택할 수 없습니다.', {
            code: 'AI_DELEGATION_RESUME_AMBIGUOUS',
            delegations: blockingDelegations.map(delegationPublicView),
          })
        }
        resumedDelegation = blockingDelegations[0] ?? null
      }

      if (workspacePoolId && (targetHomeMachineId !== requestedPoolMachineId
        || (resumedDelegation?.workspaceLease && (resumedDelegation.workspaceLease.poolId !== workspacePoolId
          || (resumedDelegation.workspaceLease.ownership && resumedDelegation.workspaceLease.ownership.machineId !== targetHomeMachineId))))) {
        return sendAiDelegationResponse(response, 409, 'AI_WORKSPACE_POOL_SCOPE_MISMATCH',
          primarySelection?.strategy === 'resume' && targetHomeMachineId !== requestedPoolMachineId && !primarySelection.machineChange
            ? `이 카드의 담당 대화가 ${machineLabel(targetHomeMachineId)}에 있어 요청한 작업공간 풀(${workspacePoolId})의 머신(${machineLabel(requestedPoolMachineId)})과 다릅니다. 사용자가 이 카드의 담당을 ${machineLabel(requestedPoolMachineId)}로 옮기기로 했다면 그 발언을 primaryMachineChange.evidence로 전달해 다시 요청하세요.`
            : '기존 담당 또는 재개 lease가 요청한 머신·작업공간 풀과 일치하지 않습니다.')
      }
      let workspacePoolResolution
      try {
        workspacePoolResolution = crossDocument ? { known: true, workspaceHint: selection.workspace, expectsWorkspacePool: false } : await resolveAiDelegationWorkspacePool({
          selection, targetCard, parentAttribution, requested: body.newConversation,
          machineId: targetHomeMachineId, workspacePoolId,
        })
      } catch (error) {
        return sendAiDelegationResponse(response, error.status ?? 409, error.reasonCode ?? 'AI_WORKSPACE_POOL_UNAVAILABLE', error.message)
      }
      if (!workspacePoolResolution.known && !resumedDelegation?.workspaceLease?.leaseId) {
        return sendAiDelegationResponse(response, 503, 'AI_DELEGATION_WORKSPACE_SCOPE_UNKNOWN',
          '현재 AI 대화의 작업공간이 등록된 pool 대상인지 확인하지 못했습니다. AionUi 대화의 workspace 정보를 확인해 주세요.', {
          code: 'AI_DELEGATION_WORKSPACE_SCOPE_UNKNOWN',
        })
      }
      const workspacePoolHint = workspacePoolResolution.workspaceHint
        ?? resumedDelegation?.workspaceLease?.projectRoot
        ?? null
      const expectsWorkspacePool = !crossDocument && Boolean(workspacePoolResolution.expectsWorkspacePool
        || resumedDelegation?.workspaceLease?.leaseId)
      if (expectsWorkspacePool && targetHomeMachineId !== machineRegistry.mainMachineId) {
        try {
          remoteWorkspacePool.pool(targetHomeMachineId)
          const capabilities = await fetchAionCoreDispatchCapabilities(targetHomeMachineId)
          if (!(capabilities?.workspaceLeaseVersion >= 3) || capabilities?.remoteWorkspaceOwnership !== true) throw Object.assign(new Error('AionCore 원격 작업공간 소유권 지원이 필요합니다.'), { reasonCode: 'AIONCORE_REMOTE_WORKSPACE_UNAVAILABLE' })
        } catch (error) {
          return sendAiDelegationResponse(response, error.status ?? 409, error.reasonCode ?? 'REMOTE_WORKSPACE_UNAVAILABLE', error.message, { targetHomeMachineId })
        }
      }
      if (expectsWorkspacePool) {
        const now = new Date().toISOString()
        let integrationChanges = { dirty: false, paths: [] }
        try {
          integrationChanges = await workspacePoolManager.integrationTrackedChanges()
        } catch (error) {
          console.warn('[AI delegation integration workspace preflight]', error)
        }
        const waitingForIntegrationClean = integrationChanges.dirty === true
        const workspacePoolSnapshot = workspacePoolManager.publicSnapshot({ machineId: targetHomeMachineId })
        const workerCounts = workspacePoolSnapshot.workspaces
          .filter((workspace) => workspace.role === 'worker')
          .reduce((counts, workspace) => {
            counts.total += 1
            counts[workspace.status] = (counts[workspace.status] ?? 0) + 1
            return counts
          }, { total: 0, idle: 0, leased: 0, quarantined: 0 })
        const workspaceWaitReasonCode = waitingForIntegrationClean
          ? integrationWorktreeDirtyReasonCode
          : 'AI_WORKSPACE_ALLOCATION_PENDING'
        const workspaceWaitMessage = waitingForIntegrationClean
          ? `${integrationWorktreeDirtyMessage} 변경을 정리하면 같은 위임이 자동으로 시작되므로 재위임하지 마세요.`
          : workerCounts.idle > 0
            ? `위임을 접수했고 작업공간을 비동기로 배정하고 있습니다. 조회 시점 기준 유휴 worker가 ${workerCounts.idle}개이므로 전체 작업공간 점유 상태가 아닙니다.`
            : '위임을 접수했고 작업공간 배정을 시작했습니다. 조회 시점 기준 유휴 worker는 0개지만 실제 용량 부족 여부는 배정 시도 후 확정됩니다. 같은 작업을 다시 위임하지 마세요.'
        const waitingDelegation = {
          id,
          requestSignature,
          ...(requestContext.retryOfRequestId ? { retryOfRequestId: requestContext.retryOfRequestId } : {}),
          mapId,
          parentCardId: parentCard.id,
          parentCardLabel: parentCard.data?.label ?? parentCard.id,
          targetCardId: targetCard.id,
          targetCardLabel: targetCard.data?.label ?? targetCard.id,
          parentConversationId: parentAttribution.conversationId,
          parentHomeMachineId,
          targetConversationId,
          targetHomeMachineId,
          childOperationId: id,
          strategy,
          // 위임 규칙으로 이어가기를 새 대화로 바꿨다면 원래 요청한 대화를 남긴다(접수 실패 재접수 판정에 쓴다).
          ...(aiPolicyResumeConversion ? { aiPolicyResumeConversion } : {}),
          ...(primarySelection ? { primarySelection } : {}),
          conversationAssessmentId: strategy === 'resume' ? conversationAssessmentId : null,
          ...(appliedContextOverride ? { contextOverride: { ...appliedContextOverride, appliedAt: now } } : {}),
          decisionReason,
          sourceRevision,
          instructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
          instructionHash: createHash('sha256').update(instruction).digest('hex'),
          state: waitingForIntegrationClean ? 'waiting-integration-clean' : 'waiting-workspace',
          resource: {
            kind: waitingForIntegrationClean ? 'integration_workspace' : 'workspace_pool',
            key: waitingForIntegrationClean
              ? workspacePoolSnapshot.integrationWorkspaceId
              : workspacePoolSnapshot.poolId,
            projectRoot: workspacePoolHint,
          },
          startedBy: parentAttribution.startedBy ?? user.id,
          pendingInstruction: instruction,
          pendingSelection: selection,
          ...(resumeRuntimePolicy ? { resumeRuntimePolicy } : {}),
          pendingWorkspaceHint: workspacePoolHint,
          ...(workspacePoolId ? { workspacePoolId } : {}),
          ...(resumedDelegation ? { resumesDelegationId: resumedDelegation.id } : {}),
          workspaceWaitStartedAt: now,
          workspaceWaitObservedAt: now,
          workspaceWaitWorkerCounts: workerCounts,
          workspaceWaitReasonCode,
          workspaceWaitMessage,
          ...(waitingForIntegrationClean ? {
            workspaceWaitError: integrationWorktreeDirtyMessage,
            integrationCleanTrackedChanges: integrationChanges.paths,
            integrationCleanWaitStartedAt: now,
          } : {}),
          createdAt: now,
          updatedAt: now,
        }
        aiDelegations.set(id, waitingDelegation)
        await persistAiDelegations()
        broadcastAiDelegationChange(waitingDelegation)
        void trackStorageBackground(() => pollAiDelegations()).catch((error) => console.warn('[AI delegation queue start]', error))
        return sendAiDelegationResponse(response, 202, workspaceWaitReasonCode, workspaceWaitMessage, {
          delegation: delegationPublicView(waitingDelegation),
          mapVersion: map.version,
          repeated: false,
          details: { observedAt: now, workerCounts },
        })
      }
      if (primarySelection) {
        const latestMap = await readMap(mapId)
        const latestCard = latestMap?.nodes.find((node) => node.id === targetCard.id)
        if (!latestCard || latestMap.trashedAt) return sendAiDelegationResponse(
          response, 409, 'AI_DELEGATION_PRIMARY_CHANGED', '위임 준비 중 대상 카드가 변경되었습니다.')
        assertAiDelegationPrimaryUnchanged(latestCard.data, primarySelection)
      }
      let workspaceLease = null
      if (expectsWorkspacePool
        && !await aionCoreSupportsWorkspaceLease(targetHomeMachineId)) {
        return sendAiDelegationResponse(response, 503, 'AIONCORE_WORKSPACE_LEASE_UNAVAILABLE',
          '현재 실행 중인 AionCore가 AI 작업공간 lease를 지원하지 않습니다. AionCore를 최신 빌드로 재기동해 주세요.', {
          code: 'AIONCORE_WORKSPACE_LEASE_UNAVAILABLE',
        })
      }
      try {
        workspaceLease = crossDocument || !expectsWorkspacePool ? null : resumedDelegation?.workspaceLease?.leaseId
          ? await workspacePoolManager.reuseLease(resumedDelegation.workspaceLease.leaseId, {
              machineId: targetHomeMachineId,
              workspacePoolId,
              mapId,
              cardId: targetCard.id,
              conversationId: targetConversationId,
            })
          : await workspacePoolManager.acquire({
              machineId: targetHomeMachineId,
              requestId: id,
              workspaceHint: workspacePoolHint ?? selection.workspace,
              workspacePoolId,
              mapId,
              cardId: targetCard.id,
              conversationId: strategy === 'resume' ? targetConversationId : '',
              cardLabel: targetCard.data?.label ?? targetCard.id,
            })
        if (workspaceLease) selection.workspace = workspaceLease.projectRoot
        if (expectsWorkspacePool && !workspaceLease) {
          throw aiDelegationDispatchError(
            '등록된 AI 작업공간 풀의 lease를 확보하지 못했습니다.',
            503,
            'AI_WORKSPACE_LEASE_REQUIRED',
          )
        }
      } catch (error) {
        if (error instanceof WorkspacePoolUnavailableError) {
          if (error.reasonCode === 'CAPACITY_EXHAUSTED' && expectsWorkspacePool) {
            const now = new Date().toISOString()
            const workspaceWaitMessage = '실제 배정 시도 결과 사용 가능한 worker가 없습니다. FIFO 대기열에 보존되었으므로 같은 작업을 다시 위임하지 마세요.'
            const waitingDelegation = {
              id,
              requestSignature,
              ...(requestContext.retryOfRequestId ? { retryOfRequestId: requestContext.retryOfRequestId } : {}),
              mapId,
              parentCardId: parentCard.id,
              parentCardLabel: parentCard.data?.label ?? parentCard.id,
              targetCardId: targetCard.id,
              targetCardLabel: targetCard.data?.label ?? targetCard.id,
              parentConversationId: parentAttribution.conversationId,
              parentHomeMachineId,
              targetConversationId,
              targetHomeMachineId,
              childOperationId: id,
              strategy,
              // 위임 규칙으로 이어가기를 새 대화로 바꿨다면 원래 요청한 대화를 남긴다(접수 실패 재접수 판정에 쓴다).
              ...(aiPolicyResumeConversion ? { aiPolicyResumeConversion } : {}),
              ...(primarySelection ? { primarySelection } : {}),
              conversationAssessmentId: strategy === 'resume' ? conversationAssessmentId : null,
              ...(appliedContextOverride ? { contextOverride: { ...appliedContextOverride, appliedAt: now } } : {}),
              decisionReason,
              sourceRevision,
              instructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
              instructionHash: createHash('sha256').update(instruction).digest('hex'),
              state: 'waiting-workspace',
              resource: {
                kind: 'workspace_pool',
                key: workspacePoolManager.publicSnapshot().poolId,
                projectRoot: workspacePoolHint,
              },
              startedBy: parentAttribution.startedBy ?? user.id,
              pendingInstruction: instruction,
              pendingSelection: selection,
              ...(resumeRuntimePolicy ? { resumeRuntimePolicy } : {}),
              pendingWorkspaceHint: workspacePoolHint,
              ...(workspacePoolId ? { workspacePoolId } : {}),
              ...(resumedDelegation ? { resumesDelegationId: resumedDelegation.id } : {}),
              workspaceWaitStartedAt: now,
              workspaceWaitReasonCode: 'CAPACITY_EXHAUSTED',
              workspaceWaitMessage,
              createdAt: now,
              updatedAt: now,
            }
            aiDelegations.set(id, waitingDelegation)
            await persistAiDelegations()
            broadcastAiDelegationChange(waitingDelegation)
            return sendAiDelegationResponse(response, 202, 'CAPACITY_EXHAUSTED', workspaceWaitMessage, {
              delegation: delegationPublicView(waitingDelegation),
              mapVersion: map.version,
              repeated: false,
            })
          }
          return sendAiDelegationResponse(response, 409, error.reasonCode, error.message, {
            code: error.code,
            details: error.details,
          })
        }
        throw error
      }

      let runtimePolicyVerification
      try {
        // 위임 접수 HTTP 요청 안의 경로다. 저장 기한·잠금을 오래 잡지 않도록 실행 환경 준비도 30초로 제한한다.
        runtimePolicyVerification = await ensureDelegationRuntimePolicy({ conversationId: targetConversationId,
          policy: resumedDelegation ? null : resumeRuntimePolicy, fetchOn: fetchAionUiOn, machineId: targetHomeMachineId, signal: runtimeLifecycle.signal,
          startTimeoutMs: AI_DELEGATION_RUNTIME_READY_TIMEOUT_MS })
        applyDelegationRuntimeSelection(selection, runtimePolicyVerification)
      } catch (error) {
        if (workspaceLease && !resumedDelegation) await cancelWorkspaceBeforeDispatch(workspaceLease.leaseId, error)
        throw error
      }
      if (resumedDelegation) {
        resumedDelegation = await updateAiDelegation(resumedDelegation.id, {
          state: 'resuming',
          resumingByDelegationId: id,
          resumeRequestedAt: new Date().toISOString(),
        })
      }

      const { token: attributionToken, attribution } = issueDelegatedAttribution({
        mapId,
        cardId: targetCard.id,
        conversationId: strategy === 'resume' ? targetConversationId : null,
        selection,
        startedBy: parentAttribution.startedBy ?? user.id,
        homeMachineId: targetHomeMachineId,
      })
      await persistAiAttributions()
      const delegatedInstruction = buildDelegatedInstruction({
        mapId,
        cardId: targetCard.id,
        editorId: parentAttribution.startedBy ?? user.id,
        attributionToken,
        instruction: crossDocument ? `${DOCUMENT_COORDINATOR_INSTRUCTION}\n\n${instruction}` : instruction,
        workspaceLease,
        sourceConversation: await resolveAiConversationSource(parentAttribution.conversationId, parentHomeMachineId, targetHomeMachineId),
        machineChange: primarySelection?.machineChange ?? null,
      })

      const delegatedConversationTitle = strategy === 'new'
        ? await formatAiCardConversationTitle(map, targetCard)
        : null
      let dispatch
      try {
        requestContext.dispatchStarted = true
        dispatch = await fetchAionUiOn(targetHomeMachineId, '/api/internal/external-conversation-dispatches', {
          method: 'POST',
          timeoutMs: 30_000,
          body: {
            operationId: id,
            actorConversationId: parentAttribution.conversationId,
            strategy,
            explicitCompletionAfterInterruption: true,
            ...(workspaceLease ? { workspaceLease } : {}),
            ...(strategy === 'resume' ? { targetConversationId } : {
              create: {
                agentId: selection.agent.id,
                title: delegatedConversationTitle,
                modelId: selection.model.id,
                mode: selection.mode?.id ?? null,
                thoughtLevel: selection.thoughtLevel?.id ?? null,
                enabledSkillIds: selection.enabledSkillIds,
                disabledBuiltinSkillIds: selection.disabledBuiltinSkillIds,
                mcpIds: selection.mcpIds,
                workspace: selection.workspace,
                ...(claudeAccountRequestId(selection.claudeAccountId) ? { claudeAccountId: claudeAccountRequestId(selection.claudeAccountId) } : {}),
              },
            }),
            instruction: delegatedInstruction,
          },
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        dispatch = await retryDispatchStatus(() => fetchAionUiOn(targetHomeMachineId, `/api/internal/external-conversation-dispatches/${encodeURIComponent(id)}`), runtimeLifecycle.signal)
        if (!dispatch) {
          aiAttributions.delete(sessionTokenKey(attributionToken))
          const definitelyRejected = Number.isInteger(error?.status)
            && error.status >= 400 && error.status < 500 && error.status !== 409 && error.status !== 429
          requestContext.definitelyRejected = definitelyRejected
          await restoreAiDelegationResumeReservation(resumedDelegation, error)
          await Promise.all([
            persistAiAttributions(),
            workspaceLease && !resumedDelegation
              ? (definitelyRejected
                  ? workspacePoolManager.cancel(workspaceLease.leaseId, 'AionCore가 위임 요청을 실행 전에 거부했습니다.')
                  : workspacePoolManager.quarantine(workspaceLease.leaseId, 'AionUi 위임 요청의 실행 여부를 확인하지 못했습니다.'))
              : Promise.resolve(),
          ])
          const dispatchBusy = error?.status === 409
          const message = dispatchBusy
            ? '대상 AI 대화가 이미 작업 중이거나 같은 위임 요청이 준비 중입니다.'
            : 'AionUi에 AI 작업을 위임하지 못했습니다.'
          return sendAiDelegationResponse(
            response,
            dispatchBusy ? 409 : 503,
            dispatchBusy ? 'AI_DELEGATION_DISPATCH_BUSY' : 'AI_DELEGATION_DISPATCH_FAILED',
            message,
          )
        }
      }

      targetConversationId = String(dispatch.conversationId ?? '').trim()
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(targetConversationId)) {
        await restoreAiDelegationResumeReservation(resumedDelegation, 'AionUi가 유효한 위임 대화 ID를 반환하지 않았습니다.')
        if (workspaceLease && !resumedDelegation) {
          await workspacePoolManager.quarantine(workspaceLease.leaseId, 'AionUi가 유효한 위임 대화 ID를 반환하지 않았습니다.')
        }
        return sendAiDelegationResponse(response, 503, 'AI_DELEGATION_DISPATCH_CONVERSATION_INVALID',
          'AionUi가 위임 대화 ID를 반환하지 않았습니다.')
      }
      if (workspaceLease) {
        try {
          workspaceLease = await workspacePoolManager.bindConversation(workspaceLease.leaseId, targetConversationId)
            ?? workspaceLease
        } catch (error) {
          console.warn('[AI delegation workspace conversation binding]', JSON.stringify({
            mapId,
            cardId: targetCard.id,
            conversationId: targetConversationId,
            leaseId: workspaceLease.leaseId,
            error: error?.message ?? String(error),
          }))
        }
      }
      if (delegatedConversationTitle) {
        try {
          await protectAionUiConversationTitle(targetConversationId, delegatedConversationTitle, targetHomeMachineId)
        } catch (error) {
          console.warn('[AI delegation conversation title protection]', JSON.stringify({
            mapId,
            cardId: targetCard.id,
            conversationId: targetConversationId,
            error: error?.message ?? String(error),
          }))
        }
      }
      attribution.conversationId = targetConversationId
      rememberAiConversationOrigin({
        conversationId: targetConversationId,
        mapId,
        cardId: targetCard.id,
        startedBy: attribution.startedBy,
        linkedAt: new Date().toISOString(),
        workspace: selection.workspace,
        workspacePoolId: workspaceLease?.poolId ?? null,
        homeMachineId: targetHomeMachineId,
      })
      aiConversationAttributions.set(conversationAttributionKey(mapId, targetCard.id), {
        mapId,
        cardId: targetCard.id,
        conversationId: targetConversationId,
        authorName: attribution.authorName,
        agentId: attribution.agentId,
        agentName: attribution.agentName,
        modelId: attribution.modelId,
        modelName: attribution.modelName,
        providerId: attribution.providerId,
        homeMachineId: targetHomeMachineId,
        startedBy: attribution.startedBy,
        linkedAt: new Date().toISOString(),
        refreshedAt: new Date().toISOString(),
      })
      await Promise.all([persistAiAttributions(), persistAiConversationAttributions(), persistAiConversationOrigins()])

      const { updatedMap, linkError } = await linkAiDelegationConversation({
        map, targetCard, targetConversationId, strategy, selection, targetHomeMachineId,
        workspaceLease, instruction, user, primarySelection, runtimePolicyVerification, startedBy: attribution.startedBy,
      })

      const now = new Date().toISOString()
      const delegation = {
        id,
        requestSignature,
        ...(requestContext.retryOfRequestId ? { retryOfRequestId: requestContext.retryOfRequestId } : {}),
        ...(runtimePolicyVerification ? { resumeRuntimePolicy, runtimePolicyVerification } : {}),
        mapId,
        ...groupScope,
        parentCardId: parentCard.id,
        parentCardLabel: parentCard.data?.label ?? parentCard.id,
        targetCardId: targetCard.id,
        targetCardLabel: targetCard.data?.label ?? targetCard.id,
        parentConversationId: parentAttribution.conversationId,
        parentHomeMachineId,
        targetConversationId,
        targetHomeMachineId,
        childOperationId: id,
        strategy,
        // 위임 규칙으로 이어가기를 새 대화로 바꿨다면 원래 요청한 대화를 남긴다(접수 실패 재접수 판정에 쓴다).
        ...(aiPolicyResumeConversion ? { aiPolicyResumeConversion } : {}),
        ...(primarySelection ? { primarySelection } : {}),
        conversationAssessmentId: strategy === 'resume' ? conversationAssessmentId : null,
        ...(appliedContextOverride ? { contextOverride: { ...appliedContextOverride, appliedAt: now } } : {}),
        decisionReason,
        sourceRevision,
        instructionPreview: instruction.replace(/\s+/g, ' ').slice(0, 240),
        instructionHash: createHash('sha256').update(instruction).digest('hex'),
        ...initialAiDelegationRuntime(dispatch, now),
        linkError,
        startedBy: attribution.startedBy,
        workspaceLease,
        ...(resumedDelegation ? { resumesDelegationId: resumedDelegation.id } : {}),
        createdAt: now,
        updatedAt: now,
      }
      if (resumedDelegation) {
        const superseded = {
          ...resumedDelegation,
          state: 'superseded',
          supersededByDelegationId: id,
          supersededAt: now,
          resumingByDelegationId: null,
          updatedAt: now,
        }
        aiDelegations.set(superseded.id, superseded)
        broadcastAiDelegationChange(superseded)
      }
      aiDelegations.set(id, delegation)
      await persistAiDelegations()
      broadcastAiDelegationChange(delegation)
      const responseReasonCode = linkError
        ? 'AI_DELEGATION_ACCEPTED_WITH_LINK_WARNING'
        : 'AI_DELEGATION_ACCEPTED'
      const responseMessage = linkError
        ? `${linkError} 위임 실행은 시작됐으며 카드 연결 상태를 확인해 주세요.`
        : 'AI 작업 위임을 접수했고 대상 대화에서 실행을 시작했습니다.'
      return sendAiDelegationResponse(response, 202, responseReasonCode, responseMessage, {
        delegation: delegationPublicView(delegation),
        mapVersion: updatedMap.version,
        repeated: false,
      })
      }
      try {
        return await (crossDocument ? groupProjects.exclusive(runDelegation) : runDelegation())
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        const expected = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599
        return sendAiDelegationResponse(response, expected ? error.status : 500,
          error.reasonCode ?? error.code ?? 'AI_DELEGATION_REQUEST_FAILED',
          expected ? error.message : 'AI 위임 요청 처리 중 서버 오류가 발생했습니다.')
      }
    }

    const cardAiConversationOpenRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversations\/([^/]+)\/open-url$/)
    if (cardAiConversationOpenRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화를 열 수 있습니다.' })
      const mapId = decodeURIComponent(cardAiConversationOpenRoute[1])
      const cardId = decodeURIComponent(cardAiConversationOpenRoute[2])
      const conversationId = decodeURIComponent(cardAiConversationOpenRoute[3])
      if (!isValidMapId(mapId)
        || !cardId || cardId.length > 120
        || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(conversationId)) {
        return sendJson(response, 400, { error: '문서, 카드 또는 대화 ID가 올바르지 않습니다.' })
      }
      const map = await readMap(mapId)
      const card = map?.nodes.find((node) => node.id === cardId)
      if (!map || map.trashedAt || !card || !isAiConversationLinked(card.data, conversationId)) {
        return sendJson(response, 404, { error: '카드에 연결된 AI 대화를 찾을 수 없습니다.' })
      }
      const linkedConversation = aiConversationLinksFromData(card.data)
        .find((link) => link.conversationId === conversationId)
      const homeMachineId = conversationHomeMachineId(conversationId, linkedConversation)
      if (!conversationAccessibleByUser(user, conversationId, linkedConversation)) {
        return sendJson(response, 403, { error: '대화 시작자와 실행 머신 권한을 확인할 수 없습니다.' })
      }
      try {
        return sendJson(response, 200, {
          conversationId,
          homeMachineId,
          homeMachineLabel: machineLabel(homeMachineId),
          homeMachineRole: homeMachineId === machineRegistry.mainMachineId ? 'main' : 'sub',
          openUrl: createAionUiConversationWebUrl(aionUiWebBaseUrlForMachine(homeMachineId), conversationId),
        })
      } catch (error) {
        if (error instanceof SubMachinePayloadError) {
          return sendJson(response, 503, { error: error.message })
        }
        console.error('[AionUi conversation open URL]', error)
        return sendJson(response, 503, { error: 'AionUi 대화 주소를 만들지 못했습니다.' })
      }
    }

    const cardConversationStartRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversation-starts$/)
    if (cardConversationStartRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { code: 'CARD_CONVERSATION_START_FORBIDDEN', error: '편집자만 카드 대화를 인계할 수 있습니다.' })
      const mapId = decodeURIComponent(cardConversationStartRoute[1])
      const cardId = decodeURIComponent(cardConversationStartRoute[2])
      if (!isValidMapId(mapId) || !cardId || cardId.length > 120) return sendJson(response, 400, { error: '문서 또는 카드 ID가 올바르지 않습니다.' })
      const scope = integrationRequestScope(request)
      const origin = delegationSourceForRequest(scope, mapId)
      const source = origin ? { ...origin, homeMachineId: conversationHomeMachineId(origin.conversationId, origin) } : null
      response.setHeader('Cache-Control', 'no-store')
      try {
        const result = await cardConversationStarts.submit({ userId: user.id, mapId, cardId, source }, await readJsonBody(request))
        return sendJson(response, ['ready', 'linked', 'failed', 'closed', 'recovery-required'].includes(result.state) ? 200 : 202, result)
      } catch (error) {
        console.warn('[Card conversation start request]', { mapId, cardId, code: error.code ?? 'CARD_CONVERSATION_START_FAILED' })
        return sendJson(response, error.cardConversationStartError ? error.status : 503, {
          code: error.cardConversationStartError ? error.code : 'CARD_CONVERSATION_START_RETRY_REQUIRED',
          error: error.cardConversationStartError ? error.message : '인계 요청을 저장하지 못했습니다. 같은 requestId로 다시 확인하세요.',
          ...(error.cardConversationStartError && Array.isArray(error.blockers) ? { blockers: error.blockers } : {}),
        })
      }
    }

    const cardAiConversationConnectionRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversations\/(lookup|connect)$/)
    if (cardAiConversationConnectionRoute && ((request.method === 'GET' && cardAiConversationConnectionRoute[3] === 'lookup')
      || (request.method === 'POST' && cardAiConversationConnectionRoute[3] === 'connect'))) {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화를 연결할 수 있습니다.' })
      const mapId = decodeURIComponent(cardAiConversationConnectionRoute[1])
      const cardId = decodeURIComponent(cardAiConversationConnectionRoute[2])
      if (!isValidMapId(mapId) || !cardId || cardId.length > 120) return sendJson(response, 400, { error: '문서 또는 카드 ID가 올바르지 않습니다.' })
      response.setHeader('Cache-Control', 'no-store')
      try {
        if (request.method === 'GET') return sendJson(response, 200, await aiConversationConnection.preview(user, mapId, cardId, String(url.searchParams.get('conversationId') ?? '').trim()))
        const body = await readJsonBody(request)
        const result = await aiConversationConnection.connect(user, mapId, cardId, body.previewToken)
        broadcastMapChange(request, mapId, 'content', user)
        broadcastEvent({ type: 'ai-conversation-linked', mapId, nodeId: cardId,
          conversationId: result.conversation.conversationId, conversation: result.conversation,
          sourceClientId: null, updatedAt: result.map.updatedAt, updatedBy: publicUser(user) })
        return sendJson(response, 200, result)
      } catch (error) {
        console.warn('[AI conversation connection failed]', { mapId, cardId, code: error.code, status: error.status })
        return sendJson(response, error.conversationConnectionError ? error.status : (error.status === 409 ? 409 : 502), {
          error: error.conversationConnectionError ? error.message : '대화를 연결하지 못했습니다. 조회와 연결을 다시 시도해 주세요. 보관함 복원이 먼저 완료되었을 수 있습니다.',
          code: error.code ?? 'AI_CONVERSATION_CONNECTION_FAILED',
        })
      }
    }

    const cardAiPrimaryRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversations\/primary$/)
    if (cardAiPrimaryRoute && request.method === 'PUT') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 담당 대화를 선택할 수 있습니다.' })
      const [, rawMapId, rawCardId] = cardAiPrimaryRoute
      const mapId = decodeURIComponent(rawMapId), cardId = decodeURIComponent(rawCardId)
      const body = await readJsonBody(request)
      if (!isValidMapId(mapId) || !validAiConversationId(body.conversationId) || !Object.hasOwn(body, 'expectedPrimaryConversationId')) {
        return sendJson(response, 400, { error: '담당으로 선택할 대화와 이전 담당 정보를 확인해 주세요.' })
      }
      return await withDocument(mapId, async () => {
        documentReconstruction.assertWritable(mapId)
        const map = await readMap(mapId), card = map?.nodes.find((node) => node.id === cardId)
        if (!map || map.trashedAt || !card) return sendJson(response, 404, { error: '카드를 찾을 수 없습니다.' })
        if (map.archivedAt || card.data.reference) return sendJson(response, 409, { error: '편집 가능한 원본 카드에서 담당 대화를 선택해 주세요.' })
        const primary = primaryAiConversationIdFromData(card.data)
        if (primary !== body.expectedPrimaryConversationId) return sendJson(response, 409, {
          error: '다른 곳에서 담당 대화가 변경되었습니다. 목록을 다시 열어 확인해 주세요.', primaryConversationId: primary,
        })
        const link = aiConversationLinksFromData(card.data).find((item) => item.conversationId === body.conversationId)
        if (!link) return sendJson(response, 409, { error: '카드에 연결된 대화만 담당으로 선택할 수 있습니다.' })
        if (!conversationAccessibleByUser(user, link.conversationId, link)) {
          return sendJson(response, 403, { error: '해당 대화의 실행 머신을 사용할 권한이 없습니다.' })
        }
        const updated = primary === link.conversationId ? map : await saveMap(mapId, {
          nodes: map.nodes.map((node) => node.id === cardId ? { ...node, data: { ...node.data, aiPrimaryConversationId: link.conversationId } } : node),
          edges: map.edges,
        }, user, map.title, map.color, 'content', { expectedVersion: map.version })
        broadcastEvent({ type: 'ai-conversation-linked', mapId, nodeId: cardId, conversationId: link.conversationId,
          sourceClientId: null, updatedAt: updated.updatedAt, updatedBy: publicUser(user) })
        return sendJson(response, 200, { map: updated, primaryConversationId: link.conversationId })
      })
    }

    const cardAiConversationItemRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversations\/([^/]+)$/)
    if (cardAiConversationItemRoute && request.method === 'DELETE') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 연결을 삭제할 수 있습니다.' })
      const mapId = decodeURIComponent(cardAiConversationItemRoute[1])
      const cardId = decodeURIComponent(cardAiConversationItemRoute[2])
      const conversationId = decodeURIComponent(cardAiConversationItemRoute[3])
      if (!isValidMapId(mapId)
        || !cardId || cardId.length > 120
        || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(conversationId)) {
        return sendJson(response, 400, { error: '문서, 카드 또는 대화 ID가 올바르지 않습니다.' })
      }
      try {
        const removed = await aiConversationRemoval.remove(user, mapId, cardId, conversationId)
        broadcastMapChange(request, mapId, 'content', user)
        if (removed.archiveState === 'missing' && removed.machineId) await recordRemovedConversationDelegations(conversationId, removed.machineId)
        console.info('[AI conversation removal]', { mapId, cardId, conversationId, archiveState: removed.archiveState })
        return sendJson(response, 200, removed)
      } catch (error) {
        console.warn('[AI conversation removal failed]', { mapId, cardId, conversationId, code: error.code, status: error.status })
        return sendJson(response, error.conversationRemovalError ? error.status : 502, {
          error: error.conversationRemovalError ? error.message
            : '대화 삭제를 완료하지 못했습니다. Aion 연결과 보관 상태 조회 기능의 적용 여부를 확인한 뒤 다시 시도해 주세요.',
          code: error.code ?? 'AI_CONVERSATION_REMOVAL_FAILED',
        })
      }
    }

    const documentAiConversationsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-conversations$/)
    if (documentAiConversationsRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 목록을 확인할 수 있습니다.' })
      const mapId = decodeURIComponent(documentAiConversationsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '문서 ID가 올바르지 않습니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '문서를 찾을 수 없습니다.' })
      // 전체 카드의 연결 기록부터 반환한다. 제목은 화면에서 카드별로 나눠 조회한다.
      const cards = await Promise.all(map.nodes
        .filter((card) => aiConversationLinksFromData(card.data).length > 0)
        .map(async (card) => ({
          ...await listCardAiConversations(user, mapId, card, { linkedOnly: true, compact: true }),
          cardTitle: card.data.label,
        })))
      return sendJson(response, 200, { mapId, documentTitle: map.title, cards })
    }

    const cardAiConversationsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/ai-conversations$/)
    if (cardAiConversationsRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 목록을 확인할 수 있습니다.' })
      const mapId = decodeURIComponent(cardAiConversationsRoute[1])
      const cardId = decodeURIComponent(cardAiConversationsRoute[2])
      if (!isValidMapId(mapId) || !cardId || cardId.length > 120) {
        return sendJson(response, 400, { error: '문서와 카드 ID가 올바르지 않습니다.' })
      }
      const map = await readMap(mapId)
      const card = map?.nodes.find((node) => node.id === cardId)
      if (!map || map.trashedAt || !card) return sendJson(response, 404, { error: '카드를 찾을 수 없습니다.' })
      // 대화 선택 화면은 연결 기록을 먼저 보여준다. 원격 머신 조회는 별도 요청에서 수행한다.
      const linkedOnly = url.searchParams.get('view') === 'linked'
      return sendJson(response, 200, await listCardAiConversations(user, mapId, card, {
        linkedOnly, compact: url.searchParams.get('view') === 'compact',
      }))
    }

    if (aionUiConversationTranscriptRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 전체 내용을 조회할 수 있습니다.' })
      const conversationId = decodeURIComponent(aionUiConversationTranscriptRoute[1])
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(conversationId)) {
        return sendJson(response, 400, { error: '올바르지 않은 AionUi 대화 ID입니다.' })
      }
      const scope = integrationRequestScope(request)
      if (!isValidMapId(scope.mapId) || !scope.cardId) {
        return sendJson(response, 400, { error: '대화가 연결된 문서와 카드 범위가 필요합니다.' })
      }
      const map = await readMap(scope.mapId)
      const card = map?.nodes.find((node) => node.id === scope.cardId)
      if (!map || map.trashedAt || !card || !isAiConversationLinked(card.data, conversationId)) {
        return sendJson(response, 404, { error: '카드에 연결된 AI 대화를 찾을 수 없습니다.' })
      }
      const linkedConversation = aiConversationLinksFromData(card.data)
        .find((link) => link.conversationId === conversationId)
      const homeMachineId = conversationHomeMachineId(conversationId, linkedConversation)
      if (!conversationAccessibleByUser(user, conversationId, linkedConversation)) {
        return sendJson(response, 403, { error: '대화 시작자와 실행 머신 권한을 확인할 수 없습니다.' })
      }
      const requestedLimit = Number(url.searchParams.get('limit') ?? 50)
      const before = String(url.searchParams.get('before') ?? '').trim()
      if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200 || before.length > 1_000) {
        return sendJson(response, 400, { error: '대화 전문 페이지의 limit 또는 before 값이 올바르지 않습니다.' })
      }
      try {
        const messageQuery = new URLSearchParams({ limit: String(requestedLimit), content_mode: 'full' })
        if (before) messageQuery.set('before', before)
        const [conversation, messagePage] = await Promise.all([
          fetchAionUiOn(homeMachineId, `/api/conversations/${encodeURIComponent(conversationId)}`),
          fetchAionUiOn(homeMachineId, `/api/conversations/${encodeURIComponent(conversationId)}/messages?${messageQuery}`, { timeoutMs: 30_000 }),
        ])
        if (!conversation || conversation.id !== conversationId) {
          return sendJson(response, 404, { error: 'AionUi 대화를 찾을 수 없습니다.' })
        }
        const messages = Array.isArray(messagePage?.items) ? messagePage.items : []
        const exportedAt = new Date().toISOString()
        const exported = buildAionUiConversationTranscript(redactAttributionTokens(conversation), redactAttributionTokens(messages), exportedAt)
        return sendJson(response, 200, {
          conversation: {
            id: conversation.id,
            name: String(conversation.name ?? ''),
            type: String(conversation.type ?? ''),
            createdAt: conversation.created_at ?? null,
            modifiedAt: conversation.modified_at ?? null,
          },
          card: { mapId: map.id, cardId: card.id, label: card.data?.label ?? card.id },
          homeMachineId,
          homeMachineLabel: machineLabel(homeMachineId),
          exportedAt,
          messageCount: messages.length,
          exportedMessageCount: exported.exportedMessageCount,
          truncated: messagePage?.has_more_before === true || messagePage?.has_more_after === true,
          page: {
            limit: requestedLimit,
            before: before || null,
            oldestCursor: messagePage?.oldest_cursor ?? null,
            newestCursor: messagePage?.newest_cursor ?? null,
            hasMoreBefore: messagePage?.has_more_before === true,
            hasMoreAfter: messagePage?.has_more_after === true,
            nextBefore: messagePage?.has_more_before === true ? messagePage?.oldest_cursor ?? null : null,
          },
          coverage: {
            complete: messagePage?.has_more_before !== true && messagePage?.has_more_after !== true,
            message: messagePage?.has_more_before === true
              ? '더 오래된 메시지가 있습니다. page.nextBefore를 before로 전달해 이어서 조회하세요.'
              : messagePage?.has_more_after === true
                ? '이 페이지보다 최신 메시지가 있어 현재 응답은 전체 전문이 아닙니다.'
                : '이 페이지에 대화의 전체 메시지 범위가 포함되었습니다.',
          },
          transcript: redactAttributionTokens(exported.transcript),
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        console.error('[AionUi conversation transcript]', error)
        return sendJson(response, 503, { error: 'AionUi 대화 전체 내용을 가져오지 못했습니다.' })
      }
    }

    const aionUiConversationAttributionRoute = url.pathname.match(/^\/api\/integrations\/aionui\/conversations\/([^/]+)\/attribution$/)
    if (aionUiConversationAttributionRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 정보를 갱신할 수 있습니다.' })
      const conversationId = decodeURIComponent(aionUiConversationAttributionRoute[1])
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(conversationId)) {
        return sendJson(response, 400, { error: '올바르지 않은 AionUi 대화 ID입니다.' })
      }
      const body = await readJsonBody(request)
      const mapId = String(body.mapId ?? '').trim().slice(0, 120)
      const cardId = String(body.cardId ?? '').trim().slice(0, 120)
      if (!isValidMapId(mapId) || !cardId) return sendJson(response, 400, { error: '문서와 카드 ID가 필요합니다.' })
      const map = await readMap(mapId)
      const card = map?.nodes.find((node) => node.id === cardId)
      if (!map || map.trashedAt || !card || !isAiConversationLinked(card.data, conversationId)) {
        return sendJson(response, 404, { error: '연결된 AI 대화의 문서 또는 카드를 찾을 수 없습니다.' })
      }
      const linkedConversation = aiConversationLinksFromData(card.data)
        .find((link) => link.conversationId === conversationId)
      if (!conversationAccessibleByUser(user, conversationId, linkedConversation)) {
        return sendJson(response, 403, { error: '대화 시작자와 실행 머신 권한을 확인할 수 없습니다.' })
      }
      try {
        const result = await refreshConversationAttribution(mapId, cardId, conversationId, user.id, linkedConversation, {
          makeCurrent: card.data?.aiConversationId === conversationId,
        })
        return sendJson(response, 200, result)
      } catch (error) {
        console.error('[AionUi conversation attribution refresh]', error)
        return sendJson(response, 503, { error: 'AionUi에서 AI 종류와 모델을 확인하지 못했습니다.' })
      }
    }

    // AI 위임 규칙은 모든 위임에 적용되는 서버 설정이다. 편집자가 계정 메뉴에서 바꾸며, 저장 시각·저장자를 남긴다.
    if (url.pathname === '/api/account/ai-delegation-policy') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 위임 규칙을 확인하고 바꿀 수 있습니다.' })
      // 서브 머신 전용 규칙은 등록된 서브 머신만 대상이다. 화면은 메인(기본 규칙)과 서브 머신 탭을 만든다.
      // 등록 정보에는 역할 필드가 없고 mainMachineId 하나로 메인을 정하므로, 메인이 아닌 등록 머신이 서브 머신이다.
      const subMachineIds = () => new Set(machineRegistry.machines
        .filter((machine) => machine.machineId !== machineRegistry.mainMachineId).map((machine) => machine.machineId))
      const policyResponse = (state) => ({
        policy: aiDelegationPolicyPublicView(state.policy), revision: state.revision, source: state.source,
        updatedAt: state.updatedAt, updatedBy: state.updatedBy, defaults: aiDelegationPolicyPublicView(defaultAiDelegationPolicy),
        machineOverrides: aiDelegationMachineOverridesPublicView(state.machineOverrides),
        mainMachineId: machineRegistry.mainMachineId,
        machines: machineRegistry.machines.map((machine) => ({ machineId: machine.machineId, label: machine.label ?? machine.machineId,
          role: machine.machineId === machineRegistry.mainMachineId ? 'main' : 'sub', enabled: machine.enabled !== false })),
      })
      if (request.method === 'GET') return sendJson(response, 200, policyResponse(aiDelegationPolicies.get()))
      if (request.method === 'PUT') {
        const body = await readJsonBody(request)
        try {
          const saved = await aiDelegationPolicies.set({ rules: body?.rules, defaultModes: body?.defaultModes,
            ...(body?.machineOverrides !== undefined ? { machineOverrides: body.machineOverrides } : {}) },
          { baseRevision: String(body?.baseRevision ?? ''), actor: publicUser(user), allowedMachineIds: subMachineIds() })
          console.info('[AI delegation policy saved]', JSON.stringify({ revision: saved.revision, updatedBy: user.id }))
          return sendJson(response, 200, policyResponse(saved))
        } catch (error) {
          if (!error.reasonCode) throw error
          return sendJson(response, error.status, { error: error.message, reasonCode: error.reasonCode,
            ...(error.current ? { current: policyResponse(error.current) } : {}) })
        }
      }
      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    // 머신별 기본 Claude 계정. 「AI 위임 규칙」의 머신 탭에서 대화를 시작하지 않고 지정한다.
    // others는 문서·카드 대화와 AI 위임, coordinator는 그룹 총괄 대화의 기본 계정이다. 빈 값이면 지정을 해제한다.
    if (url.pathname === '/api/account/claude-account-policy') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 기본 Claude 계정을 바꿀 수 있습니다.' })
      if (request.method !== 'PUT') return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      const body = await readJsonBody(request)
      const role = String(body?.role ?? '')
      if (!['others', 'coordinator'].includes(role)) return sendJson(response, 400, { error: '기본 계정의 용도가 올바르지 않습니다.' })
      const machineId = normalizeMachineId(body?.machineId)
      const machine = machineId ? findMachine(machineRegistry, machineId) : null
      if (!machine || (machineId !== machineRegistry.mainMachineId && !machineAccessibleByUser(user, machineId))) {
        return sendJson(response, 404, { error: '사용할 수 있는 실행 머신이 아닙니다.' })
      }
      const accountId = String(body?.accountId ?? '').trim()
      if (accountId) {
        // 그 머신의 AionCore 계정 목록에 있는 계정만 저장한다. 목록을 확인하지 못하면 저장하지 않는다.
        let accounts
        try {
          const agents = await fetchAionUiOn(machineId, '/api/agents/management')
          accounts = (Array.isArray(agents) ? agents : []).flatMap((agent) => normalizeClaudeAccounts(agent) ?? [])
        } catch (error) {
          throwIfRuntimeStopping(error, runtimeLifecycle.signal)
          return sendJson(response, 503, { error: `${machine.label ?? machineId}의 Claude 계정 목록을 확인하지 못해 저장하지 않았습니다.` })
        }
        if (!accounts.some((account) => account.id === accountId)) {
          return sendJson(response, 409, { error: `${machine.label ?? machineId}에서 해당 Claude 계정을 찾을 수 없어 저장하지 않았습니다.` })
        }
      }
      try {
        await aiClaudeAccountPolicy.set(machineId, role, accountId)
      } catch (error) {
        if (error.status) return sendJson(response, error.status, { error: error.message })
        throw error
      }
      console.info('[Claude account policy saved]', JSON.stringify({ machineId, role, accountId: accountId || null, updatedBy: user.id }))
      return sendJson(response, 200, { machineId, claudeAccountPolicy: aiClaudeAccountPolicy.get(machineId) })
    }

    // 분산 작업은 사용자가 계정 설정에서 켤 때만 동작한다. 끈 상태에서는 메인 머신만 대상으로 남는다.
    if (url.pathname === '/api/account/distributed-work') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 분산 작업 설정을 사용할 수 있습니다.' })

      if (request.method === 'GET') {
        return sendJson(response, 200, {
          settings: userDistributedWork(user),
          targets: distributedWorkTargets(machineRegistry, distributedWorkSettings.get(user.id), machineViewer(user)),
        })
      }

      if (request.method === 'PUT') {
        const body = await readJsonBody(request)
        if (typeof body?.enabled !== 'boolean') {
          return sendJson(response, 400, { error: '분산 작업 사용 여부가 올바르지 않습니다.' })
        }
        const requested = normalizeDistributedWorkSettings(body)
        if (requested.enabled && requested.defaultMachineId) {
          const machine = findMachine(machineRegistry, requested.defaultMachineId)
          if (!machine || !machineTargetableBy(machineRegistry, machine, machineViewer(user))) {
            return sendJson(response, 400, { error: '선택한 기본 머신을 사용할 수 없습니다.' })
          }
        }
        distributedWorkSettings.set(user.id, requested)
        await persistDistributedWorkSettings()
        return sendJson(response, 200, {
          settings: userDistributedWork(user),
          targets: distributedWorkTargets(machineRegistry, requested, machineViewer(user)),
        })
      }

      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    // AionUi는 짧게 살아 있는 일회용 코드로 영구 Runner 토큰을 한 번만 교환한다.
    // 이 요청 자체에는 브라우저 세션이 없지만, 256-bit 코드를 가진 클라이언트만 성공한다.
    if (request.method === 'POST' && url.pathname === '/api/machines/runner/pairing/exchange') {
      const body = await readJsonBody(request)
      let pairing
      try {
        pairing = machinePairingStore.consume(body?.pairingCode)
      } catch (error) {
        if (error instanceof MachinePairingError) {
          return sendJson(response, 401, { error: error.message, reasonCode: error.reasonCode })
        }
        throw error
      }

      const machine = findMachine(machineRegistry, pairing.machineId)
      const requestingUser = users.find((candidate) => candidate.id === pairing.requestedByUserId)
      if (!machine
        || machine.machineId === machineRegistry.mainMachineId
        || !machine.enabled
        || !requestingUser
        || !canEdit(requestingUser)
        || !machineManageableBy(machineRegistry, machine.machineId, machineViewer(requestingUser))) {
        return sendJson(response, 409, { error: '페어링할 수 있는 서브 머신이 아닙니다.', reasonCode: 'PAIRING_MACHINE_UNAVAILABLE' })
      }

      const token = `mnprn_${randomBytes(32).toString('base64url')}`
      clearRunnerRuntimeRouting(machine.machineId)
      machineRegistry = setMachineToken(machineRegistry, machine.machineId, token)
      machineOperationQueue.wake(machine.machineId)
      await persistMachineRegistry()
      return sendJson(response, 200, {
        schemaVersion: 1,
        apiUrl: runnerApiBaseUrl,
        machineId: machine.machineId,
        label: machine.label,
        token,
      })
    }

    const remotePoolRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/workspace-pool$/)
    const remoteRecoveryRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/workspace-pool\/leases\/([^/]+)\/(retry-integration|retry-preparation|release-unstarted)$/)
    if (remotePoolRoute || remoteRecoveryRoute) {
      const user = requireSignedInUser(request, response)
      if (!user) return
      const machineId = normalizeMachineId((remotePoolRoute ?? remoteRecoveryRoute)[1])
      if (!canEdit(user) || !machineManageableBy(machineRegistry, machineId, machineViewer(user))) return sendJson(response, 403, { error: '본인 소유 머신의 풀만 관리할 수 있습니다.' })
      try {
        // 서버 메모리의 Runner 전달 대기열 수도 함께 보여 준다. Runner 내부 진행 중 작업은 이 값에 포함되지 않는다.
        if (remotePoolRoute && request.method === 'GET') return sendJson(response, 200, {
          ...remoteWorkspacePool.snapshot(machineId), operationQueue: machineOperationQueue.snapshot(machineId),
        })
        if (remotePoolRoute && request.method === 'PUT') return sendJson(response, 200, await remoteWorkspacePool.approve(machineId, await readJsonBody(request)))
        if (remoteRecoveryRoute && request.method === 'POST') {
          const lease = remoteWorkspacePool.scoped(remoteRecoveryRoute[2])
          if (lease.ownership.machineId !== machineId) return sendJson(response, 403, { error: 'lease 머신 귀속이 다릅니다.' })
          if (remoteRecoveryRoute[3] === 'release-unstarted') {
            const input = await readJsonBody(request)
            const delegation = aiDelegations.get(lease.requestId)
            // 사람이 보존 기록과 현재 lease 값을 대조한 요청만 받는다. 같은 값의 재요청은 저장된 결과를 돌려준다.
            if (input?.confirmed !== true || input.delegationId !== lease.requestId || input.expectedLeaseId !== lease.leaseId
              || input.expectedGeneration !== lease.ownership.generation || input.expectedBaseCommit !== lease.baseCommit) {
              return sendJson(response, 409, { error: '반환할 위임·lease·세대·기준 커밋을 확인한 요청이 필요합니다.', reasonCode: 'REMOTE_WORKSPACE_RELEASE_CONFIRMATION_REQUIRED' })
            }
            const recordRelease = (result) => delegation && delegation.workspaceResult?.releaseKind !== UNSTARTED_RELEASE
              ? updateAiDelegation(delegation.id, { workspaceResult: result }) : delegation
            if (lease.status === 'completed' && lease.result?.releaseKind === UNSTARTED_RELEASE) {
              const updated = await recordRelease(lease.result)
              return sendJson(response, 200, { result: lease.result, repeated: true, ...(updated ? { delegation: delegationPublicView(updated) } : {}) })
            }
            if (!unstartedReleaseDelegationEvidence(lease, machineId).ok) {
              return sendJson(response, 409, { error: '하위 실행이 시작되지 않았다는 위임 기록을 확인하지 못해 작업공간 격리를 유지했습니다.', reasonCode: 'REMOTE_WORKSPACE_UNSTARTED_EVIDENCE_REQUIRED' })
            }
            // Core에 같은 실행 기록이 없다는 조회는 보조 근거다. 조회 실패나 다른 응답이면 반환하지 않는다.
            try {
              await readAiDelegationDispatchStatus(fetchAionUiOn, { machineId, operationId: delegation.childOperationId ?? delegation.id })
              return sendJson(response, 409, { error: 'AionCore에 같은 위임의 실행 기록이 있어 작업공간을 반환하지 않았습니다.', reasonCode: 'REMOTE_WORKSPACE_DISPATCH_RECORDED' })
            } catch (error) {
              throwIfRuntimeStopping(error, runtimeLifecycle.signal)
              if (error.code !== 'AI_DELEGATION_STATUS_NOT_FOUND' || error.cause?.code !== 'EXTERNAL_DISPATCH_NOT_FOUND') {
                return sendJson(response, 409, { error: 'AionCore의 실행 기록 부재를 확인하지 못해 작업공간을 반환하지 않았습니다.', reasonCode: 'REMOTE_WORKSPACE_DISPATCH_UNCONFIRMED' })
              }
            }
            const result = await remoteWorkspacePool.releaseUnstarted(lease.leaseId, {
              reason: '하위 실행 전에 끝난 위임의 격리 작업공간을 결과 없이 반환했습니다.',
              evidence: { kind: 'operator', delegationId: delegation.id, failureReasonCode: delegation.failureReasonCode,
                instructionHash: delegation.instructionHash ?? null, dispatchLookup: 'EXTERNAL_DISPATCH_NOT_FOUND', requestedBy: user.id },
            })
            const updated = await recordRelease(result)
            return sendJson(response, 200, { result, ...(updated ? { delegation: delegationPublicView(updated) } : {}) })
          }
          if (remoteRecoveryRoute[3] === 'retry-preparation') {
            const delegation = aiDelegations.get(lease.requestId)
            if (!delegation || delegation.targetHomeMachineId !== machineId || delegation.mapId !== lease.mapId
              || delegation.targetCardId !== lease.cardId || !['waiting-workspace', 'recovery-required'].includes(delegation.state)) return sendJson(response, 409, { error: '보존된 준비 대기 위임을 확인할 수 없습니다.' })
            const workspaceLease = await remoteWorkspacePool.retryPreparation(lease.leaseId, await readJsonBody(request))
            await updateAiDelegation(delegation.id, { state: 'waiting-workspace', workspaceLease, childStatus: null, childError: null })
            return sendJson(response, 200, { workspaceLease, state: 'waiting-workspace' })
          }
          const input = await readJsonBody(request)
          // 재시도는 봉인된 결과부터 다시 통합하도록 통합 대기로 돌리고, 실제 통합은 위임 대기열이 이어간다.
          // 이어갈 위임이 통합 복구 대기 상태가 아니면 lease를 바꾸지 않는다.
          if (lease.sealed && ['quarantined', 'awaiting-conflict-resolution'].includes(lease.status)
            && aiDelegations.get(lease.requestId)?.state !== 'integration-recovery-required') {
            return sendJson(response, 409, { error: '통합을 이어갈 위임이 통합 복구 대기 상태가 아니어서 통합을 다시 시작하지 않았습니다.',
              reasonCode: 'REMOTE_WORKSPACE_INTEGRATION_RETRY_DELEGATION_REQUIRED' })
          }
          const result = await remoteWorkspacePool.retryIntegration(lease.leaseId, input)
          const delegation = aiDelegations.get(lease.requestId)
          // 다시 대기열에 넣은 결과는 대기열이 통합을 시작하기 전의 위임만 통합 대기로 바꾼다. 이미 진행 중인 통합 결과를 덮어쓰지 않는다.
          const eligibleStates = result?.phase === INTEGRATION_REQUEUED ? ['integration-recovery-required'] : ['integration-recovery-required', 'waiting-integration']
          if (delegation && eligibleStates.includes(delegation.state)
            && ['completed', 'waiting-integration'].includes(result?.status)) {
            await updateAiDelegation(delegation.id, { state: result.status === 'completed' ? 'waiting-parent' : 'waiting-integration',
              workspaceResult: result, workspaceError: null, childStatus: 'completed', childError: null, integrationError: null })
          }
          return sendJson(response, 200, result)
        }
        return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      } catch (error) {
        if (error.storageResourceError) throw error
        return sendJson(response, 409, { error: error.message, reasonCode: error.reasonCode ?? error.code })
      }
    }

    const remoteArtifactRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/runner\/workspace-artifacts\/([^/]+)\/(baseline|result|release|integration-[1-9][0-9]?|candidate-[1-9][0-9]?)\/(manifest|complete|chunks\/\d+)$/)
    if (remoteArtifactRoute) {
      const machine = requireRunnerMachine(request, response, remoteArtifactRoute[1])
      if (!machine) return
      await noteMachineSeen(machine.machineId)
      try {
        const body = request.method === 'POST' ? await readJsonBody(request) : undefined
        return sendJson(response, 200, await remoteWorkspacePool.artifactRequest(machine.machineId, remoteArtifactRoute[2], remoteArtifactRoute[3], remoteArtifactRoute[4], request.method, body))
      } catch (error) {
        if (error.storageResourceError) throw error
        return sendJson(response, 409, { error: error.message, reasonCode: error.reasonCode ?? error.code })
      }
    }

    // Runner는 사용자 세션이 아니라 머신 토큰으로 인증한다.
    const machineRunnerClaimRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/runner\/operations\/claim$/)
    if (request.method === 'POST' && machineRunnerClaimRoute) {
      const runnerToken = runnerBearerToken(request)
      const machine = requireRunnerMachine(request, response, machineRunnerClaimRoute[1])
      if (!machine) return
      const body = await readJsonBody(request)
      const waitMs = Math.max(0, Math.min(machineOperationLongPollMs, Math.trunc(Number(body?.waitMs)) || machineOperationLongPollMs))
      noteRunnerCallbackBaseUrl(machine.machineId, body?.callbackBaseUrl)
      noteRunnerObservedAddress(machine.machineId, request)
      await noteMachineSeen(machine.machineId)

      // long-poll 도중 Runner가 끊기면 깨어난 이 요청이 오퍼레이션을 가져가 버린다.
      // 전달되지 못한 응답의 오퍼레이션은 대기열로 되돌려야 다음 Runner가 받을 수 있다.
      let claimed = []
      let delivered = false
      const releaseClaimed = () => {
        if (delivered || claimed.length === 0) return
        const operationIds = claimed.map((operation) => operation.operationId)
        claimed = []
        machineOperationQueue.release(machine.machineId, operationIds)
      }
      response.once('finish', () => { delivered = true })
      response.once('close', releaseClaimed)

      if (currentStorageBudget()) currentStorageBudget().phase = 'runner-long-poll'
      const pollStarted = performance.now()
      claimed = await machineOperationQueue.waitForClaim(machine.machineId, {
        limit: Number(body?.limit) || 1,
        waitMs,
        // 토큰 재발급·폐기 중 깨어난 구 Runner가 새 작업을 가져가지 못하게 한다.
        shouldClaim: () => verifyMachineToken(machineRegistry, machine.machineId, runnerToken),
      })
      request.storageTiming?.addDuration('runnerLongPollMs', performance.now() - pollStarted)
      // 대기 중에 이미 close가 발생했다면 위 핸들러는 빈 목록을 보았으므로 여기서 되돌린다.
      // 요청 스트림은 본문을 다 읽으면 정상적으로 destroy되므로 판단 근거로 쓸 수 없다.
      if (response.destroyed || response.writableEnded || request.socket?.destroyed === true) {
        releaseClaimed()
        return
      }
      if (!verifyMachineToken(machineRegistry, machine.machineId, runnerToken)) {
        return sendJson(response, 401, { error: 'Runner 인증에 실패했습니다.' })
      }
      return sendJson(response, 200, { operations: claimed })
    }

    const machineRunnerResultRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/runner\/operations\/([^/]+)\/result$/)
    if (request.method === 'POST' && machineRunnerResultRoute) {
      const machineId = normalizeMachineId(machineRunnerResultRoute[1])
      const operationId = machineRunnerResultRoute[2]
      const operationToken = String(request.headers['x-mnp-operation-token'] ?? '')
      const currentTokenIsValid = verifyMachineToken(machineRegistry, machineId, runnerBearerToken(request))
      const operationTokenIsValid = machineOperationQueue.verifyResultToken(machineId, operationId, operationToken)
      if (!currentTokenIsValid && !operationTokenIsValid) {
        return sendJson(response, 401, { error: 'Runner 결과 인증에 실패했습니다.' })
      }
      const body = await readJsonBody(request)
      try {
        const settled = machineOperationQueue.settle(machineId, operationId, body)
        return sendJson(response, 200, settled)
      } catch (error) {
        if (error instanceof MachineOperationError) return sendJson(response, 409, { error: error.message, reasonCode: error.reasonCode })
        throw error
      }
    }

    const machineRunnerHeartbeatRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/runner\/heartbeat$/)
    if (request.method === 'POST' && machineRunnerHeartbeatRoute) {
      const machine = requireRunnerMachine(request, response, machineRunnerHeartbeatRoute[1])
      if (!machine) return
      const body = await readJsonBody(request)
      noteRunnerCallbackBaseUrl(machine.machineId, body?.callbackBaseUrl)
      noteRunnerObservedAddress(machine.machineId, request)
      await noteMachineSeen(machine.machineId)
      try { await remoteWorkspacePool.observe(machine.machineId, body?.workspacePool) } catch (error) {
        if (error.storageResourceError) throw error
        return sendJson(response, 409, { error: error.message, reasonCode: error.reasonCode ?? error.code })
      }
      return sendJson(response, 200, {
        machineId: machine.machineId,
        label: machine.label,
        longPollMs: machineOperationLongPollMs,
        queue: machineOperationQueue.snapshot(machine.machineId),
        serverStartedAt,
        coordinatorId: remoteWorkspacePool.state.coordinatorId,
      })
    }

    // Runner를 거쳐 그 머신의 AionUi까지 실제로 닿는지 확인한다.
    const machineProbeRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/probe$/)
    if (request.method === 'POST' && machineProbeRoute) {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 머신 연결을 확인할 수 있습니다.' })

      const machineId = normalizeMachineId(machineProbeRoute[1])
      const machine = findMachine(machineRegistry, machineId)
      if (!machine) return sendJson(response, 404, { error: '등록된 머신을 찾지 못했습니다.' })
      if (!machineTargetableBy(machineRegistry, machine, machineViewer(user))
        && !machineManageableBy(machineRegistry, machineId, machineViewer(user))) {
        return sendJson(response, 403, { error: '본인 소유 머신만 연결을 확인할 수 있습니다.' })
      }

      const startedAt = Date.now()
      try {
        const snapshot = await fetchAionUiOn(machineId, '/api/internal/conversation-runtimes/active', { timeoutMs: 5_000 })
        return sendJson(response, 200, {
          machineId,
          reachable: true,
          elapsedMs: Date.now() - startedAt,
          conversationCount: Array.isArray(snapshot?.items) ? snapshot.items.length : null,
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        return sendJson(response, 200, {
          machineId,
          reachable: false,
          elapsedMs: Date.now() - startedAt,
          reasonCode: error instanceof MachineOperationError ? error.reasonCode : null,
          error: error instanceof Error ? error.message : 'AionUi에 연결하지 못했습니다.',
        })
      }
    }

    const machinePairingRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/pairing$/)
    if (request.method === 'POST' && machinePairingRoute) {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 Runner를 연결할 수 있습니다.' })
      const machineId = normalizeMachineId(machinePairingRoute[1])
      if (!machineManageableBy(machineRegistry, machineId, machineViewer(user))) {
        return sendJson(response, 403, { error: '본인이 등록한 서브 머신의 Runner만 연결할 수 있습니다.' })
      }
      const machine = findMachine(machineRegistry, machineId)
      if (!machine || machine.machineId === machineRegistry.mainMachineId || !machine.enabled) {
        return sendJson(response, 409, { error: '활성화된 서브 머신만 Runner를 연결할 수 있습니다.' })
      }

      const pairing = machinePairingStore.issue({ machineId, requestedByUserId: user.id })
      return sendJson(response, 200, {
        machineId,
        expiresAt: pairing.expiresAt,
        launchUrl: createAionUiRunnerPairingUrl(runnerApiBaseUrl, pairing.code, machineId),
      })
    }

    // 기존 CLI Runner와의 호환을 위해 직접 토큰 API는 유지하되 UI에서는 노출하지 않는다.
    const machineTokenRoute = url.pathname.match(/^\/api\/machines\/([^/]+)\/token$/)
    if (machineTokenRoute) {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 Runner 토큰을 다룰 수 있습니다.' })
      if (!machineManageableBy(machineRegistry, machineTokenRoute[1], machineViewer(user))) {
        return sendJson(response, 403, { error: '본인이 등록한 서브 머신의 Runner 토큰만 다룰 수 있습니다.' })
      }

      if (request.method === 'POST') {
        const machineId = normalizeMachineId(machineTokenRoute[1])
        machinePairingStore.revokeMachine(machineId)
        const token = `mnprn_${randomBytes(32).toString('base64url')}`
        clearRunnerRuntimeRouting(machineId)
        try {
          machineRegistry = setMachineToken(machineRegistry, machineId, token)
        } catch (error) {
          if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
          throw error
        }
        // 대기 중인 구 토큰 long-poll을 즉시 깨워 재인증시킨다.
        machineOperationQueue.wake(machineId)
        await persistMachineRegistry()
        return sendJson(response, 200, { machineId, token })
      }

      if (request.method === 'DELETE') {
        const machineId = normalizeMachineId(machineTokenRoute[1])
        machinePairingStore.revokeMachine(machineId)
        clearRunnerRuntimeRouting(machineId)
        try {
          machineRegistry = setMachineToken(machineRegistry, machineId, null)
        } catch (error) {
          if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
          throw error
        }
        // 토큰을 폐기하면 그 머신으로 향하던 요청은 더 이상 전달될 수 없다.
        machineOperationQueue.cancelMachine(machineId, 'Runner 토큰이 폐기되었습니다.')
        await persistMachineRegistry()
        return sendJson(response, 200, machineRegistryResponse(user))
      }

      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    // 머신 목록은 편집자가 모두 조회하지만, 등록과 삭제는 소유자와 관리자만 할 수 있다.
    if (url.pathname === '/api/machines') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 머신 목록을 사용할 수 있습니다.' })

      if (request.method === 'GET') {
        return sendJson(response, 200, machineRegistryResponse(user))
      }

      if (request.method === 'POST') {
        const body = await readJsonBody(request)
        const targetMachineId = normalizeMachineId(body?.machineId)
        const existingMachine = findMachine(machineRegistry, targetMachineId)
        // 이미 등록된 머신을 고치는 경우에는 소유자와 관리자만 허용한다.
        if (existingMachine
          && !machineManageableBy(machineRegistry, targetMachineId, machineViewer(user))) {
          return sendJson(response, 403, { error: '본인이 등록한 서브 머신만 수정할 수 있습니다.' })
        }
        try {
          machineRegistry = upsertSubMachine(machineRegistry, {
            ...body,
            // 기존 머신은 소유자 변경을 명시한 경우에만 이전한다.
            ownerUserId: existingMachine
              ? (user.role === 'admin' && body?.ownerUserId ? body.ownerUserId : existingMachine.ownerUserId)
              : (user.role === 'admin' && body?.ownerUserId ? body.ownerUserId : user.id),
          })
        } catch (error) {
          if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
          throw error
        }
        await persistMachineRegistry()
        return sendJson(response, 200, machineRegistryResponse(user))
      }

      if (request.method === 'DELETE') {
        const body = await readJsonBody(request)
        const removedMachineId = normalizeMachineId(body?.machineId)
        if (findMachine(machineRegistry, removedMachineId)
          && !machineManageableBy(machineRegistry, removedMachineId, machineViewer(user))) {
          return sendJson(response, 403, { error: '본인이 등록한 서브 머신만 삭제할 수 있습니다.' })
        }
        try {
          machineRegistry = removeSubMachine(machineRegistry, body?.machineId)
        } catch (error) {
          if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
          throw error
        }
        machinePairingStore.revokeMachine(removedMachineId)
        clearRunnerRuntimeRouting(removedMachineId)
        // 등록이 사라진 머신으로 향하던 요청은 영원히 전달될 수 없으므로 즉시 실패로 확정한다.
        machineOperationQueue.cancelMachine(removedMachineId)
        // 삭제한 머신을 기본값으로 쓰던 사용자는 조회 시 자동으로 해제되지만 저장값도 함께 정리한다.
        for (const [userId, settings] of distributedWorkSettings.entries()) {
          if (settings.defaultMachineId !== removedMachineId) continue
          distributedWorkSettings.set(userId, { ...settings, defaultMachineId: null })
        }
        await Promise.all([persistMachineRegistry(), persistDistributedWorkSettings()])
        await aiDelegationPolicies.removeMachine(removedMachineId)
        return sendJson(response, 200, machineRegistryResponse(user))
      }

      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    if (url.pathname === '/api/integrations/aionui/push-notifications') {
      const user = requireUser(request, response)
      if (!user) return
      if (request.method !== 'POST') return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      try {
        const result = await sendUserMobilePush(user, await readJsonBody(request))
        return sendJson(response, 202, result)
      } catch (error) {
        return sendJson(response, error.status ?? 503, { error: '푸시 알림을 접수하지 못했습니다.',
          code: error.code ?? error.reasonCode ?? 'PUSH_FAILED' })
      }
    }

    if (url.pathname === '/api/integrations/aionui/dialog-preferences') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화 시작 화면을 설정할 수 있습니다.' })
      if (request.method === 'GET') return sendJson(response, 200, { userId: user.id, sections: aiDialogPreferences.get(user.id) })
      if (request.method !== 'PATCH') return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      const body = await readJsonBody(request)
      if (body?.expectedUserId !== user.id) return sendJson(response, 409, { error: '로그인 계정이 변경되었습니다. 대화 시작 창을 다시 열어 주세요.' })
      if (Object.keys(body).some(key => !['expectedUserId', 'sections'].includes(key))) return sendJson(response, 400, { error: '지원하지 않는 화면 설정입니다.' })
      try {
        return sendJson(response, 200, { userId: user.id, sections: await aiDialogPreferences.patch(user.id, body.sections) })
      } catch (error) {
        return sendJson(response, error.status ?? 500, { error: error.status ? error.message : '계정의 접힘 상태를 저장하지 못했습니다.' })
      }
    }

    if (url.pathname === '/api/integrations/aionui/workspaces') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 작업공간 이력을 사용할 수 있습니다.' })

      if (!['GET', 'POST', 'DELETE'].includes(request.method)) return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
      const body = request.method === 'GET' ? {} : await readJsonBody(request)
      if (body?.expectedUserId !== undefined && body.expectedUserId !== user.id) {
        return sendJson(response, 409, { error: '로그인 계정이 변경되었습니다. 대화 시작 창을 다시 열어 주세요.' })
      }
      const queryMachineId = url.searchParams.get('machineId')
      if (queryMachineId && body?.machineId && queryMachineId !== body.machineId) {
        return sendJson(response, 400, { error: '작업공간 이력의 머신 정보가 일치하지 않습니다.' })
      }
      let machineId
      try {
        // 머신을 보내지 않는 구버전 클라이언트는 메인 이력만 사용한다.
        machineId = resolveTargetMachineForUser(user, body?.machineId || queryMachineId || machineRegistry.mainMachineId).machineId
      } catch (error) {
        return sendJson(response, 400, { error: error.message })
      }
      const historyKey = JSON.stringify([user.id, machineId])
      const result = (workspaces) => ({ userId: user.id, machineId, workspaces })

      if (request.method === 'GET') {
        return sendJson(response, 200, result(aiWorkspaceHistories.get(historyKey) ?? []))
      }

      if (request.method === 'POST') {
        const currentWorkspaces = aiWorkspaceHistories.get(historyKey) ?? []

        if (typeof body?.workspace === 'string') {
          const workspace = body.workspace.trim()
          if (!workspace || workspace.length > AI_WORKSPACE_MAX_LENGTH) {
            return sendJson(response, 400, { error: '추가할 작업공간이 올바르지 않습니다.' })
          }
          const workspaces = rememberAiWorkspace(currentWorkspaces, workspace)
          aiWorkspaceHistories.set(historyKey, workspaces)
          await persistAiWorkspaceHistories()
          return sendJson(response, 200, result(workspaces))
        }

        if (body?.migration === true) {
          if (!Array.isArray(body.workspaces) || body.workspaces.length > AI_WORKSPACE_HISTORY_LIMIT
            || body.workspaces.some((workspace) => typeof workspace !== 'string'
              || !workspace.trim()
              || workspace.trim().length > AI_WORKSPACE_MAX_LENGTH)) {
            return sendJson(response, 400, { error: '가져올 작업공간 이력이 올바르지 않습니다.' })
          }
          if (aiWorkspaceHistories.has(historyKey)) return sendJson(response, 200, result(currentWorkspaces))
          const workspaces = normalizeAiWorkspaceHistory(body.workspaces)
          aiWorkspaceHistories.set(historyKey, workspaces)
          await persistAiWorkspaceHistories()
          return sendJson(response, 200, result(workspaces))
        }

        return sendJson(response, 400, { error: '추가할 작업공간이 올바르지 않습니다.' })
      }

      if (request.method === 'DELETE') {
        const workspace = typeof body.workspace === 'string' ? body.workspace.trim() : ''
        if (!workspace || workspace.length > AI_WORKSPACE_MAX_LENGTH) {
          return sendJson(response, 400, { error: '삭제할 작업공간이 올바르지 않습니다.' })
        }
        const workspaces = removeAiWorkspace(aiWorkspaceHistories.get(historyKey) ?? [], workspace)
        aiWorkspaceHistories.set(historyKey, workspaces)
        await persistAiWorkspaceHistories()
        return sendJson(response, 200, result(workspaces))
      }

      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    if (request.method === 'GET' && url.pathname === '/api/integrations/aionui/directories') {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 작업공간을 탐색할 수 있습니다.' })
      if (!isLocalLoopbackRequest(request)) {
        return sendJson(response, 403, {
          code: 'REMOTE_CLIENT',
          error: '작업공간 탐색은 서버와 같은 PC에서만 할 수 있습니다. 경로를 직접 입력해 주세요.',
        })
      }

      const requestedPath = (url.searchParams.get('path') ?? '').trim()
      if (requestedPath.length > AI_WORKSPACE_MAX_LENGTH) {
        return sendJson(response, 400, { error: '탐색할 경로가 너무 깁니다.' })
      }
      if (!requestedPath) return sendJson(response, 200, await listWorkspaceRoots())

      try {
        return sendJson(response, 200, await listWorkspaceDirectory(requestedPath))
      } catch (error) {
        if (error?.code === 'ENOENT') return sendJson(response, 404, { error: '폴더를 찾을 수 없습니다.' })
        if (error?.code === 'ENOTDIR') return sendJson(response, 400, { error: '폴더가 아닙니다.' })
        if (error?.code === 'EACCES' || error?.code === 'EPERM') {
          return sendJson(response, 403, { error: '이 폴더를 읽을 권한이 없습니다.' })
        }
        console.error('[workspace browse]', error)
        return sendJson(response, 500, { error: '폴더 목록을 불러오지 못했습니다.' })
      }
    }

    if (['/api/integrations/aionui/workspace-context', '/api/integrations/aionui/workspace-settings'].includes(url.pathname)) {
      const user = requireSignedInUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 작업공간을 설정할 수 있습니다.' })
      try {
        const body = request.method === 'POST' ? await readJsonBody(request) : Object.fromEntries(url.searchParams)
        const { machineId, machine, targets } = resolveTargetMachineForUser(user, body.machineId)
        if (request.method === 'POST' && url.pathname.endsWith('/workspace-settings')) {
          const setting = await aiWorkspaceSettings.save({ ...body, machineId }, publicUser(user))
          return sendJson(response, 200, { setting })
        }
        if (request.method !== 'GET' || !url.pathname.endsWith('/workspace-context')) return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
        return sendJson(response, 200, { ...await aiWorkspaceSettings.context({ mapId: body.mapId, groupId: body.groupId, machineId }),
          machines: targets.machines, machineRole: machine.role, workspaceBrowseAvailable: machine.role === 'main' && isLocalLoopbackRequest(request) })
      } catch (error) { return sendJson(response, error.status ?? 500, { error: error.message }) }
    }

    if (request.method === 'GET' && url.pathname === '/api/integrations/aionui/options') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '편집자만 AI 대화를 시작할 수 있습니다.' })

      let resolvedTarget = null
      try {
        resolvedTarget = resolveTargetMachineForUser(user, url.searchParams.get('machineId'))
        const { machineId, machine, targets } = resolvedTarget
        const workspaceContext = await aiWorkspaceSettings.context({ mapId: url.searchParams.get('mapId') || '', machineId })
        const workspaceOptions = { defaultWorkspace: workspaceContext.workspace, workspaceContext }
        const [agents, providers, skills, mcpServers] = await Promise.all([
          fetchAionUiOn(machineId, '/api/agents/management'),
          fetchAionUiOn(machineId, '/api/providers'),
          fetchAionUiOn(machineId, '/api/skills'),
          fetchAionUiOn(machineId, '/api/mcp/servers'),
        ])
        const normalizedAgents = (Array.isArray(agents) ? agents : [])
          .filter((agent) => agent?.enabled !== false && agent?.installed === true)
          .map((agent) => normalizeAionUiAgent(agent, Array.isArray(providers) ? providers.filter((item) => item?.enabled !== false) : []))
          .filter((agent) => agent.models.length > 0 || agent.backend === 'aionrs')
        const normalizedSkills = normalizeAionUiSkills(skills)
        const normalizedMcpServers = normalizeAionUiMcpServers(mcpServers)
        return sendJson(response, 200, {
          connected: true,
          machineId,
          machineLabel: machine.label,
          machineRole: machine.role,
          machines: targets.machines,
          ...(url.searchParams.get('purpose') === 'dooray-response' ? { pushMachines: mobilePushTargets(user, machineRegistry, mobilePushAccess) } : {}),
          aionUiUrl: machine.role === 'main' ? activeAionUiBaseUrl : null,
          protocol: 'aionui://conversation/new',
          ...workspaceOptions,
          workspaceBrowseAvailable: machine.role === 'main' && isLocalLoopbackRequest(request),
          agents: url.searchParams.get('purpose') === 'dooray-response' ? filterAutomatedAiAgents(normalizedAgents) : normalizedAgents,
          skills: normalizedSkills,
          mcpServers: normalizedMcpServers,
          ...(normalizedAgents.some((agent) => agent.claudeAccounts)
            ? { claudeAccountPolicy: aiClaudeAccountPolicy.get(machineId) } : {}),
        })
      } catch (error) {
        throwIfRuntimeStopping(error, runtimeLifecycle.signal)
        if (error instanceof SubMachinePayloadError) return sendJson(response, 400, { error: error.message })
        console.error('[AionUi integration]', error)
        return sendJson(response, error.status ?? 503, {
          error: error.status === 409 ? error.message : 'AionUi에 연결할 수 없습니다. AionUi가 실행 중인지 확인해 주세요.',
          connected: false,
          ...(resolvedTarget ? {
            machineId: resolvedTarget.machineId,
            machineLabel: resolvedTarget.machine.label,
            machineRole: resolvedTarget.machine.role,
            machines: resolvedTarget.targets.machines,
            protocol: 'aionui://conversation/new',
            defaultWorkspace: '',
            workspaceBrowseAvailable: false,
            agents: [],
            skills: [],
            mcpServers: [],
          } : {}),
        })
      }
    }

    if (request.method === 'POST' && url.pathname === '/api/account/password') {
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어 계정은 비밀번호를 변경할 수 없습니다.' })
      const body = await readJsonBody(request)
      const currentPassword = String(body.currentPassword ?? '')
      const newPassword = String(body.newPassword ?? '')
      if (!currentPassword) return sendJson(response, 400, { error: '현재 비밀번호를 입력해 주세요.' })
      if (newPassword.length < 8) return sendJson(response, 400, { error: '새 비밀번호는 8자 이상이어야 합니다.' })
      if (newPassword.length > 128) return sendJson(response, 400, { error: '새 비밀번호는 128자 이하여야 합니다.' })
      const currentHash = hashPassword(currentPassword, user.salt)
      if (!timingSafeEqual(user.passwordHash, currentHash)) {
        return sendJson(response, 401, { error: '현재 비밀번호가 올바르지 않습니다.' })
      }
      if (timingSafeEqual(user.passwordHash, hashPassword(newPassword, user.salt))) {
        return sendJson(response, 400, { error: '현재 비밀번호와 다른 비밀번호를 입력해 주세요.' })
      }
      user.salt = randomBytes(16).toString('hex')
      user.passwordHash = hashPassword(newPassword, user.salt)
      user.updatedAt = new Date().toISOString()
      const currentToken = parseCookies(request).get('mnp_session') ?? null
      await invalidateUserSessions(user.id, currentToken)
      await persistUsers()
      return sendJson(response, 200, { ok: true })
    }

    if (url.pathname === '/api/admin/editors') {
      const admin = requireAdmin(request, response)
      if (!admin) return
      if (request.method === 'GET') {
        const editors = users.filter((candidate) => candidate.role === 'editor').map(accountUser)
        return sendJson(response, 200, { editors })
      }
      if (request.method === 'POST') {
        const body = await readJsonBody(request)
        const name = String(body.name ?? '').trim().slice(0, 60)
        const email = String(body.email ?? '').trim().toLowerCase().slice(0, 160)
        const suppliedPassword = String(body.password ?? '')
        if (name.length < 2) return sendJson(response, 400, { error: '이름을 2자 이상 입력해 주세요.' })
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: '올바른 이메일을 입력해 주세요.' })
        if (users.some((candidate) => candidate.email.toLowerCase() === email)) return sendJson(response, 409, { error: '이미 사용 중인 이메일입니다.' })
        if (suppliedPassword && suppliedPassword.length < 8) return sendJson(response, 400, { error: '비밀번호는 8자 이상이어야 합니다.' })
        const generatedPassword = suppliedPassword || temporaryPassword()
        const salt = randomBytes(16).toString('hex')
        const now = new Date().toISOString()
        const editor = {
          id: `user-editor-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
          name,
          email,
          role: 'editor',
          mainMachineAllowed: false,
          active: true,
          createdAt: now,
          updatedAt: now,
          lastLoginAt: null,
          createdBy: admin.id,
          salt,
          passwordHash: hashPassword(generatedPassword, salt),
        }
        users.push(editor)
        await persistUsers()
        return sendJson(response, 201, {
          editor: accountUser(editor),
          temporaryPassword: suppliedPassword ? null : generatedPassword,
        })
      }
      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    const editorPasswordRoute = url.pathname.match(/^\/api\/admin\/editors\/([^/]+)\/reset-password$/)
    if (editorPasswordRoute && request.method === 'POST') {
      const admin = requireAdmin(request, response)
      if (!admin) return
      const editorId = decodeURIComponent(editorPasswordRoute[1])
      const editor = users.find((candidate) => candidate.id === editorId && candidate.role === 'editor')
      if (!editor) return sendJson(response, 404, { error: '편집자 계정을 찾을 수 없습니다.' })
      const password = temporaryPassword()
      editor.salt = randomBytes(16).toString('hex')
      editor.passwordHash = hashPassword(password, editor.salt)
      editor.updatedAt = new Date().toISOString()
      await invalidateUserSessions(editor.id)
      await persistUsers()
      return sendJson(response, 200, { editor: accountUser(editor), temporaryPassword: password })
    }

    const editorAccountRoute = url.pathname.match(/^\/api\/admin\/editors\/([^/]+)$/)
    if (editorAccountRoute) {
      const admin = requireAdmin(request, response)
      if (!admin) return
      const editorId = decodeURIComponent(editorAccountRoute[1])
      const editor = users.find((candidate) => candidate.id === editorId && candidate.role === 'editor')
      if (!editor) return sendJson(response, 404, { error: '편집자 계정을 찾을 수 없습니다.' })

      if (request.method === 'PATCH') {
        const body = await readJsonBody(request)
        const name = body.name === undefined ? editor.name : String(body.name).trim().slice(0, 60)
        const email = body.email === undefined ? editor.email : String(body.email).trim().toLowerCase().slice(0, 160)
        const active = body.active === undefined ? editor.active !== false : body.active === true
        if (name.length < 2) return sendJson(response, 400, { error: '이름을 2자 이상 입력해 주세요.' })
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: '올바른 이메일을 입력해 주세요.' })
        if (users.some((candidate) => candidate.id !== editor.id && candidate.email.toLowerCase() === email)) {
          return sendJson(response, 409, { error: '이미 사용 중인 이메일입니다.' })
        }
        if (body.mainMachineAllowed !== undefined && typeof body.mainMachineAllowed !== 'boolean') return sendJson(response, 400, { error: '메인 머신 허용 값은 boolean이어야 합니다.' })
        if (body.mainMachineAllowed !== undefined) editor.mainMachineAllowed = body.mainMachineAllowed
        const wasActive = editor.active !== false
        editor.name = name
        editor.email = email
        editor.active = active
        editor.updatedAt = new Date().toISOString()
        if (!active) {
          await invalidateUserSessions(editor.id)
          if (wasActive) await decommissionEditorMachines(editor.id)
        }
        await persistUsers()
        return sendJson(response, 200, { editor: accountUser(editor) })
      }

      if (request.method === 'DELETE') {
        users = users.filter((candidate) => candidate.id !== editor.id)
        await invalidateUserSessions(editor.id)
        await decommissionEditorMachines(editor.id, { remove: true })
        for (const key of aiWorkspaceHistories.keys()) {
          if (JSON.parse(key)[0] === editor.id) aiWorkspaceHistories.delete(key)
        }
        distributedWorkSettings.delete(editor.id)
        await persistAiWorkspaceHistories()
        await persistDistributedWorkSettings()
        await persistUsers()
        return sendJson(response, 200, { deletedId: editor.id })
      }
      return sendJson(response, 405, { error: '지원하지 않는 요청입니다.' })
    }

    if (request.method === 'GET' && url.pathname === '/api/events') {
      const user = requireUser(request, response)
      if (!user) return
      const clientId = String(url.searchParams.get('clientId') ?? '').slice(0, 120) || `stream-${randomBytes(8).toString('hex')}`
      const requestedMapId = String(url.searchParams.get('mapId') ?? '')
      const mapId = isValidMapId(requestedMapId) ? requestedMapId : null
      response.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      })
      response.write(`data: ${JSON.stringify({ type: 'connected', user: publicUser(user), clientId, mapId })}\n\n`)
      eventClients.set(response, {
        clientId,
        mapId,
        user: publicUser(user),
        localLoopback: isLocalLoopbackRequest(request),
        selectionDeviceKey: aiConversationSelectionDeviceKey(requestClientAddress(request)),
      })
      broadcastPresence(mapId)
      void trackStorageBackground(() => refreshAiConversationRuntimeLibrary())
        .then((summaries) => {
          if (!eventClients.has(response)) return
          response.write(`data: ${JSON.stringify({ type: 'ai-conversation-runtime-summary-snapshot', summaries })}\n\n`)
          if (mapId) {
            const runtimes = aiConversationRuntimeSnapshot(mapId)
            response.write(`data: ${JSON.stringify({ type: 'ai-conversation-runtime-snapshot', mapId, runtimes })}\n\n`)
          }
        })
        .catch((error) => console.warn('[AI conversation runtime initial refresh]', error))
      const cleanup = () => removeEventClient(response)
      request.on('close', cleanup)
      request.on('aborted', cleanup)
      response.on('error', cleanup)
      return
    }

    if (request.method === 'POST' && url.pathname === '/api/presence/cursor') {
      const user = requireUser(request, response)
      if (!user) return
      const body = await readJsonBody(request)
      const mapId = String(body.mapId ?? '')
      const x = Number(body.x)
      const y = Number(body.y)
      if (!isValidMapId(mapId) || !Number.isFinite(x) || !Number.isFinite(y)) {
        return sendJson(response, 400, { error: '올바르지 않은 커서 위치입니다.' })
      }
      broadcastEvent({
        type: 'cursor',
        mapId,
        x,
        y,
        sourceClientId: requestClientId(request),
        user: publicUser(user),
        updatedAt: new Date().toISOString(),
      })
      return sendJson(response, 200, { ok: true })
    }

    if (request.method === 'GET' && url.pathname === '/api/notifications') {
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 200, { notifications: [] })
      await ensureScheduleNotifications(user)
      return sendJson(response, 200, { notifications: (await listNotifications(user.id)).map(notificationPublicView) })
    }

    if (request.method === 'POST' && url.pathname === '/api/notifications/read-all') {
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 200, { notifications: [] })
      const readAt = new Date().toISOString()
      const notifications = (await listNotifications(user.id)).map((notification) => ({
        ...notification,
        readAt: notification.readAt ?? readAt,
      }))
      await writeStoredArray(notificationFileForUser(user.id), notifications)
      broadcastEvent({ type: 'notifications-read', userId: user.id, notificationId: null, readAt }, (client) => client.user.id === user.id)
      return sendJson(response, 200, { notifications: notifications.map(notificationPublicView) })
    }

    const notificationReadRoute = url.pathname.match(/^\/api\/notifications\/([^/]+)\/read$/)
    if (notificationReadRoute && request.method === 'PATCH') {
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 404, { error: '알림을 찾을 수 없습니다.' })
      const notificationId = decodeURIComponent(notificationReadRoute[1])
      const notifications = await listNotifications(user.id)
      const target = notifications.find((notification) => notification.id === notificationId)
      if (!target) return sendJson(response, 404, { error: '알림을 찾을 수 없습니다.' })
      const readAt = target.readAt ?? new Date().toISOString()
      const updated = notifications.map((notification) => notification.id === notificationId ? { ...notification, readAt } : notification)
      await writeStoredArray(notificationFileForUser(user.id), updated)
      broadcastEvent({ type: 'notifications-read', userId: user.id, notificationId, readAt }, (client) => client.user.id === user.id)
      return sendJson(response, 200, { notification: notificationPublicView({ ...target, readAt }) })
    }

    if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
      const token = parseCookies(request).get('mnp_session')
      if (token) {
        const session = sessions.get(sessionTokenKey(token))
        sessions.delete(sessionTokenKey(token))
        if (session?.persistent) await persistSessions()
      }
      return sendJson(response, 200, { ok: true }, {
        'Set-Cookie': 'mnp_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0',
      })
    }

    if (request.method === 'GET' && url.pathname === '/api/document-groups') {
      const user = requireUser(request, response)
      if (!user) return
      const mapIds = url.searchParams.getAll('mapId')
      if (!mapIds.length || mapIds.length > 60 || mapIds.some((id) => id.length > 120 || !isValidMapId(id))) {
        return sendJson(response, 400, { error: '그룹을 확인할 문서 ID를 1~60개 지정하세요.' })
      }
      return sendJson(response, 200, { documentGroups: await readDocumentGroups(mapIds) })
    }

    if (request.method === 'GET' && url.pathname === '/api/search') {
      const user = requireUser(request, response)
      if (!user) return
      try {
        return sendJson(response, 200, await globalSearchResponse(url))
      } catch (error) {
        if (error instanceof GlobalSearchInputError) {
          return sendJson(response, error.status, { error: error.message, code: error.code })
        }
        throw error
      }
    }

    if (request.method === 'GET' && url.pathname === '/api/maps') {
      const user = requireUser(request, response)
      if (!user) return
      const allMaps = await listMaps({ includeArchived: true, includeTrashed: true })
      const maps = allMaps.filter((map) => !map.archivedAt && !map.trashedAt)
      const lifecycleCounts = { archived: allMaps.filter((map) => map.archivedAt && !map.trashedAt).length,
        trashed: allMaps.filter((map) => map.trashedAt).length }
      const documentLayout = await readDocumentLayout(maps.map((map) => map.id))
      let payload
      try {
        const documentGroups = await readDocumentGroups(maps.map((map) => map.id), { maps, layout: documentLayout })
        const groupsByMap = new Map(documentGroups.map((context) => [context.mapId, context]))
        payload = {
          maps: maps.map((map) => ({ ...map, ...documentGroupFields(groupsByMap.get(map.id)) })),
          documentLayout, documentGroups, documentGroupsStatus: 'available',
        }
      } catch {
        // 총괄 부가 정보 오류 때문에 기존 문서 목록까지 열리지 않는 회귀를 막는다.
        payload = { maps, documentLayout, documentGroupsStatus: 'unavailable',
          documentGroupsWarning: '문서 목록은 확인했지만 그룹 부가 정보를 확인하지 못했습니다. 소속 없음으로 판단하지 말고 그룹 정보를 다시 조회하세요.' }
      }
      return sendJson(response, 200, { ...payload, lifecycleCounts })
    }

    if (request.method === 'GET' && url.pathname === '/api/shared-knowledge/audit') {
      const user = requireUser(request, response)
      if (!user) return
      const requestedMapIdParameter = url.searchParams.get('mapId')
      const requestedMapId = requestedMapIdParameter?.trim() ?? ''
      if (requestedMapIdParameter !== null && !isValidMapId(requestedMapId)) {
        return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      }
      const summaries = await listMaps()
      const selectedSummaries = requestedMapId
        ? summaries.filter((summary) => summary.id === requestedMapId)
        : summaries
      if (requestedMapId && selectedSummaries.length === 0) {
        return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      }
      const maps = (await Promise.all(selectedSummaries.map((summary) => readMap(summary.id)))).filter(Boolean)
      return sendJson(response, 200, { audit: buildSharedKnowledgeAudit(maps) })
    }

    const sharedKnowledgeReviewContextRoute = url.pathname.match(
      /^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/shared-knowledge-review-context$/,
    )
    if (sharedKnowledgeReviewContextRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(sharedKnowledgeReviewContextRoute[1])
      const cardId = decodeURIComponent(sharedKnowledgeReviewContextRoute[2])
      if (!isValidMapId(mapId) || !cardId || cardId.length > 120) {
        return sendJson(response, 400, { error: '문서 또는 카드 ID가 올바르지 않습니다.' })
      }
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMapProjection(mapId, {}, ({ map }) => reviewMap(map, cardId))
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const rawCommentLimit = url.searchParams.get('commentLimit')
      const commentLimit = rawCommentLimit === null ? 10 : Number(rawCommentLimit)
      if (!Number.isInteger(commentLimit) || commentLimit < 0 || commentLimit > 20) {
        return sendJson(response, 400, { error: 'commentLimit은 0~20의 정수여야 합니다.' })
      }
      const includeCommentDetail = url.searchParams.get('includeCommentDetail') === 'true'
      try {
        const context = buildSharedKnowledgeReviewContext(map, cardId)
        const allComments = await listComments(mapId, cardId)
        const dependencies = await reviewDependencies(map, cardId, allComments)
        const comments = commentLimit > 0
          ? [...allComments].reverse().slice(0, commentLimit).map((comment) => commentForResponse(comment, includeCommentDetail))
          : []
        return sendJson(response, 200, {
          context: {
            ...context,
            reviewContextToken: dependencies.token,
            sources: dependencies.sources,
            documentGroups: await readDocumentGroupsSnapshot([mapId]),
            accessUrl: `${publicBaseUrl}/mindmap/${encodeURIComponent(mapId)}/${encodeURIComponent(cardId)}`,
            comments,
            commentsPage: {
              total: allComments.length,
              returned: comments.length,
              order: 'desc',
              includesDetail: includeCommentDetail,
            },
          },
        })
      } catch (error) {
        if (sendSharedKnowledgeMaintenanceError(response, error)) return
        throw error
      }
    }

    const sharedKnowledgeReviewsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/shared-knowledge\/reviews$/)
    if (sharedKnowledgeReviewsRoute && request.method === 'POST') {
      const mapId = decodeURIComponent(sharedKnowledgeReviewsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 공유 지식 검토 결과를 저장할 수 없습니다.' })
      const existing = await readMap(mapId)
      if (!existing || existing.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const body = await readJsonBody(request)
      const baseVersion = Number(body.baseVersion)
      if (!Number.isInteger(baseVersion) || baseVersion < 1) {
        return sendJson(response, 400, { error: '검토 문맥에서 확인한 문서 버전을 입력해 주세요.' })
      }
      const contextual = Array.isArray(body.patches) && body.patches.length > 0 && body.patches.every((p) => p.reviewContextToken !== undefined)
      if (!contextual && baseVersion !== existing.version) {
        return sendJson(response, 409, {
          error: '다른 사용자가 먼저 문서를 변경했습니다. 검토 후보와 문맥을 다시 조회해 주세요.',
          code: 'VERSION_CONFLICT',
          currentVersion: existing.version,
          reasonCode: 'READ_DEPENDENCY_CHANGED', outcome: 'not-applied', retryable: false,
          conflicts: [{ resource: mapId, field: 'version', expected: baseVersion, current: existing.version, kind: 'READ_DEPENDENCY_CHANGED' }],
        })
      }

      let prepared
      try {
        prepared = prepareSharedKnowledgeReviewBatch(existing, body.patches)
        for (const patch of body.patches) if (patch.reviewContextToken !== undefined) {
          const current = await reviewDependencies(existing, patch.cardId, await listComments(mapId, patch.cardId))
          validateReviewContext(existing, patch.reviewContextToken, current.token)
        }
      } catch (error) {
        if (sendSharedKnowledgeMaintenanceError(response, error)) return
        throw error
      }

      let map
      let verifiedChanges
      try {
        map = await saveMap(
          mapId,
          prepared.map,
          user,
          existing.title,
          existing.color,
          'shared-knowledge-review',
          {
            sharedKnowledgeReviewRequests: prepared.reviewRequests,
            expectedVersion: existing.version,
            validatePayload: (payload) => {
              verifiedChanges = verifySharedKnowledgeReviewChanges(payload, prepared.changes)
            },
          },
        )
      } catch (error) {
        if (error?.code === 'VERSION_CONFLICT') {
          return sendJson(response, 409, {
            error: '다른 사용자가 먼저 문서를 변경했습니다. 검토 후보와 문맥을 다시 조회해 주세요.',
            code: 'VERSION_CONFLICT',
            currentVersion: error.currentVersion,
          })
        }
        if (sendSharedKnowledgeMaintenanceError(response, error)) return
        throw error
      }

      broadcastMapChange(request, mapId, 'shared-knowledge-reviewed', user)
      return sendJson(response, 200, {
        document: mapSummary(map),
        changes: verifiedChanges,
        atomic: true,
      })
    }

    const mapImageAssetRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/images\/([^/]+)$/)
    if (mapImageAssetRoute && request.method === 'GET') {
      const user = requireUser(request, response)
      if (!user) return
      const mapId = decodeURIComponent(mapImageAssetRoute[1])
      const assetId = decodeURIComponent(mapImageAssetRoute[2])
      if (!isValidMapId(mapId) || !isValidImageAssetId(assetId)) {
        return sendJson(response, 400, { error: '올바르지 않은 이미지 자산 경로입니다.' })
      }
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '이미지가 속한 문서를 찾을 수 없습니다.' })
      try {
        const content = await readFile(imageAssetFile(mapId, assetId))
        response.writeHead(200, {
          'Content-Type': imageAssetMimeType(assetId),
          'Content-Length': content.length,
          'Cache-Control': 'private, max-age=31536000, immutable',
          'Content-Disposition': 'inline',
          'X-Content-Type-Options': 'nosniff',
        })
        response.end(content)
        return
      } catch (error) {
        if (error?.code === 'ENOENT') return sendJson(response, 404, { error: '이미지 자산을 찾을 수 없습니다.' })
        throw error
      }
    }

    if (mapImageAssetRoute && request.method === 'DELETE') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 이미지 자산을 삭제할 수 없습니다.' })
      const mapId = decodeURIComponent(mapImageAssetRoute[1])
      const assetId = decodeURIComponent(mapImageAssetRoute[2])
      if (!isValidMapId(mapId) || !isValidImageAssetId(assetId)) {
        return sendJson(response, 400, { error: '올바르지 않은 이미지 자산 경로입니다.' })
      }
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '이미지가 속한 문서를 찾을 수 없습니다.' })
      const deletedNodeIds = map.nodes
        .filter((node) => node.data?.kind === 'image' && node.data?.image?.assetId === assetId)
        .map((node) => node.id)
      const deletedNodeIdSet = new Set(deletedNodeIds)
      let updatedMap = map
      if (deletedNodeIds.length > 0) {
        updatedMap = await saveMap(mapId, {
          nodes: map.nodes.filter((node) => !deletedNodeIdSet.has(node.id)),
          edges: map.edges.filter((edge) => !deletedNodeIdSet.has(edge.source) && !deletedNodeIdSet.has(edge.target)),
        }, user, undefined, undefined, 'content')
      }
      if (deletedNodeIds.length > 0) broadcastMapChange(request, mapId, 'content', user)
      return sendJson(response, 200, {
        deletedAssetId: null,
        retainedAssetId: assetId,
        assetDeletionDeferred: true,
        deletedNodeIds,
        map: updatedMap,
        summary: mapSummary(updatedMap),
      })
    }

    const mapImageUploadRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/images$/)
    if (mapImageUploadRoute && request.method === 'POST') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 이미지를 추가할 수 없습니다.' })
      const mapId = decodeURIComponent(mapImageUploadRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '이미지를 추가할 문서를 찾을 수 없습니다.' })
      const declaredSize = Number(request.headers['content-length'])
      if (Number.isFinite(declaredSize) && declaredSize > imageAssetMaxBytes) {
        return sendJson(response, 413, { error: `이미지는 ${Math.round(imageAssetMaxBytes / 1_000_000)}MB 이하만 추가할 수 있습니다.` })
      }
      const content = await readBinaryBody(request, imageAssetMaxBytes)
      const detectedType = detectImageAssetType(content)
      if (!detectedType) {
        return sendJson(response, 415, { error: 'PNG, JPEG, GIF 또는 WebP 이미지만 추가할 수 있습니다.' })
      }
      const assetId = `${randomBytes(16).toString('hex')}.${detectedType.extension}`
      const targetDirectory = imageAssetsDirectoryForMap(mapId)
      await mkdir(targetDirectory, { recursive: true })
      await writeFile(imageAssetFile(mapId, assetId), content, { flag: 'wx', mode: 0o600 })
      return sendJson(response, 201, {
        image: {
          assetId,
          mimeType: detectedType.mimeType,
        },
      })
    }

    if (request.method === 'GET' && url.pathname === '/api/maps/trash') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 휴지통을 볼 수 없습니다.' })
      return sendJson(response, 200, { maps: await listMaps({ trashedOnly: true }) })
    }

    if (request.method === 'DELETE' && url.pathname === '/api/maps/trash') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 휴지통 문서를 영구 삭제할 수 없습니다.' })
      const body = await readJsonBody(request)
      const trash = await listMaps({ trashedOnly: true })
      const requestedIds = body.all === true
        ? trash.map((map) => map.id)
        : Array.isArray(body.mapIds) ? [...new Set(body.mapIds)] : []
      if (requestedIds.length === 0) return sendJson(response, 400, { error: '영구 삭제할 휴지통 문서를 선택해 주세요.' })
      if (requestedIds.some((mapId) => typeof mapId !== 'string' || !isValidMapId(mapId))) {
        return sendJson(response, 400, { error: '올바르지 않은 문서 ID가 포함되어 있습니다.' })
      }
      const trashIds = new Set(trash.map((map) => map.id))
      if (requestedIds.some((mapId) => !trashIds.has(mapId))) {
        return sendJson(response, 404, { error: '휴지통에서 일부 문서를 찾을 수 없습니다. 목록을 새로고침해 주세요.' })
      }
      const deletedIds = await permanentlyDeleteTrashedMaps(requestedIds)
      if (!deletedIds) return sendJson(response, 409, { error: '휴지통 상태가 변경되었습니다. 목록을 새로고침해 주세요.' })
      broadcastEvent({
        type: 'map-changed',
        mapId: null,
        action: body.all === true ? 'trash-emptied' : 'trash-deleted',
        deletedIds,
        sourceClientId: requestClientId(request),
        updatedAt: new Date().toISOString(),
        updatedBy: publicUser(user),
      })
      return sendJson(response, 200, {
        deletedIds,
        trash: await listMaps({ trashedOnly: true }),
      })
    }

    if (request.method === 'POST' && url.pathname === '/api/maps') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) {
        return sendJson(response, 403, { error: '뷰어는 마인드맵을 생성할 수 없습니다.' })
      }
      const body = await readJsonBody(request)
      if (!isValidMap(body.map)) return sendJson(response, 400, { error: '올바르지 않은 마인드맵 데이터입니다.' })
      if (body.color !== undefined && !mapColors.includes(body.color)) return sendJson(response, 400, { error: '올바르지 않은 문서 색상입니다.' })
      assertConversationContentAccess(user, null, body.map)
      const mapId = request.storageNewMapId
      const map = await saveMap(mapId, body.map, user, body.title, body.color)
      const maps = await listMaps()
      const documentLayout = await reconcileDocumentLayout(maps.map((item) => item.id))
      broadcastMapChange(request, mapId, 'created', user)
      return sendJson(response, 201, { map, summary: mapSummary(map), documentLayout })
    }

    if (request.method === 'PATCH' && url.pathname === '/api/maps/layout') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 문서 그룹과 순서를 변경할 수 없습니다.' })
      const body = await readJsonBody(request)
      return await groupProjects.exclusive(async () => {
      const maps = await listMaps()
      const mapIds = maps.map((map) => map.id)
      if (!isCompleteDocumentLayout(body.documentLayout, mapIds)) {
        return sendJson(response, 400, { error: '문서 그룹과 순서 데이터가 올바르지 않습니다.' })
      }
      const documentLayout = normalizeDocumentLayout(body.documentLayout, mapIds)
      await groupProjects.validateLayout(documentLayout)
      await writeDocumentLayout(documentLayout)
      broadcastEvent({
        type: 'map-changed',
        mapId: null,
        action: 'layout',
        sourceClientId: requestClientId(request),
        updatedAt: new Date().toISOString(),
        updatedBy: publicUser(user),
      })
      return sendJson(response, 200, { maps: await listMaps(), documentLayout })
      })
    }

    if (request.method === 'PATCH' && url.pathname === '/api/maps/order') {
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 문서 순서를 변경할 수 없습니다.' })
      const body = await readJsonBody(request)
      const requestedIds = Array.isArray(body.mapIds) ? [...new Set(body.mapIds)] : []
      const existingIds = (await listMaps()).map((map) => map.id)
      const hasSameMaps = requestedIds.length === existingIds.length
        && requestedIds.every((mapId) => typeof mapId === 'string' && existingIds.includes(mapId))
      if (!hasSameMaps) return sendJson(response, 400, { error: '문서 순서 데이터가 올바르지 않습니다.' })
      const orderIndex = new Map(requestedIds.map((mapId, index) => [mapId, index]))
      const currentLayout = await readDocumentLayout(existingIds)
      const groups = currentLayout.groups.map((group) => ({
        ...group,
        mapIds: [...group.mapIds].sort((first, second) => orderIndex.get(first) - orderIndex.get(second)),
      }))
      const groupsById = new Map(groups.map((group) => [group.id, group]))
      const documentLayout = {
        version: 1,
        groups,
        items: currentLayout.items
          .map((item, index) => ({
            item,
            index,
            order: item.type === 'map'
              ? orderIndex.get(item.id)
              : Math.min(...(groupsById.get(item.id)?.mapIds ?? []).map((mapId) => orderIndex.get(mapId)), Number.MAX_SAFE_INTEGER),
          }))
          .sort((first, second) => first.order - second.order || first.index - second.index)
          .map(({ item }) => item),
      }
      await writeDocumentLayout(documentLayout)
      broadcastEvent({
        type: 'map-changed',
        mapId: null,
        action: 'order',
        sourceClientId: requestClientId(request),
        updatedAt: new Date().toISOString(),
        updatedBy: publicUser(user),
      })
      return sendJson(response, 200, { maps: await listMaps(), documentLayout })
    }

    const commentStatsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/comments\/stats$/)
    if (commentStatsRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(commentStatsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      return sendJson(response, 200, { stats: buildNodeCommentStats(await listComments(mapId)) })
    }

    const commentReactionRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/comments\/([^/]+)\/reactions$/)
    if (commentReactionRoute && request.method === 'POST') {
      const mapId = decodeURIComponent(commentReactionRoute[1])
      const commentId = decodeURIComponent(commentReactionRoute[2])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어는 댓글 반응을 변경할 수 없습니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const body = await readJsonBody(request)
      const emoji = String(body.emoji ?? '')
      if (!commentReactions.includes(emoji)) return sendJson(response, 400, { error: '지원하지 않는 댓글 반응입니다.' })
      const comments = await listComments(mapId)
      const target = comments.find((item) => item.id === commentId)
      if (!target) return sendJson(response, 404, { error: '댓글을 찾을 수 없습니다.' })
      const currentUsers = Array.isArray(target.reactions?.[emoji]) ? target.reactions[emoji] : []
      const reacted = currentUsers.includes(user.id)
      validateCommentCondition(mapId, target, body, 'reaction', comments, user.id)
      const comment = {
        ...target,
        reactions: {
          ...target.reactions,
          [emoji]: reacted ? currentUsers.filter((userId) => userId !== user.id) : [...currentUsers, user.id],
        },
      }
      await writeStoredArray(commentFileForMap(mapId), comments.map((item) => item.id === commentId ? comment : item))
      broadcastEvent({ type: 'comment-changed', mapId, nodeId: comment.nodeId, action: 'updated', comment })
      return sendJson(response, 200, { comment })
    }

    const commentResolveRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/comments\/([^/]+)\/resolve$/)
    if (commentResolveRoute && request.method === 'PATCH') {
      const mapId = decodeURIComponent(commentResolveRoute[1])
      const commentId = decodeURIComponent(commentResolveRoute[2])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어는 댓글 상태를 변경할 수 없습니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const comments = await listComments(mapId)
      const target = comments.find((item) => item.id === commentId)
      if (!target) return sendJson(response, 404, { error: '댓글을 찾을 수 없습니다.' })
      if (!canEdit(user) && target.author.id !== user.id) {
        return sendJson(response, 403, { error: '댓글 작성자 또는 편집자만 해결 상태를 변경할 수 있습니다.' })
      }
      const body = await readJsonBody(request)
      const resolved = body.resolved === true
      validateCommentCondition(mapId, target, body, 'resolve', comments, user.id)
      const comment = {
        ...target,
        resolvedAt: resolved ? new Date().toISOString() : null,
        resolvedBy: resolved ? publicUser(user) : null,
      }
      await writeStoredArray(commentFileForMap(mapId), comments.map((item) => item.id === commentId ? comment : item))
      broadcastEvent({ type: 'comment-changed', mapId, nodeId: comment.nodeId, action: 'updated', comment })
      return sendJson(response, 200, { comment })
    }

    const commentItemRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/comments\/([^/]+)$/)
    if (commentItemRoute && request.method === 'PATCH') {
      const mapId = decodeURIComponent(commentItemRoute[1])
      const commentId = decodeURIComponent(commentItemRoute[2])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어는 댓글을 수정할 수 없습니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const comments = await listComments(mapId)
      const target = comments.find((item) => item.id === commentId)
      if (!target) return sendJson(response, 404, { error: '댓글을 찾을 수 없습니다.' })
      if (!canEdit(user) && target.author.id !== user.id) {
        return sendJson(response, 403, { error: '댓글 작성자 또는 편집자만 댓글을 수정할 수 있습니다.' })
      }
      const body = await readJsonBody(request)
      if (typeof body.expectedText === 'string' && target.text !== body.expectedText) {
        conflict('COMMENT_CONFLICT', 'FIELD_CONFLICT', `${mapId}/comments/${commentId}`, 'text', digest(body.expectedText), digest(target.text), target.nodeId)
      }
      validateCommentCondition(mapId, target, body, 'update', comments, user.id)
      const updatedContent = updateCommentContent(target, body)
      if (updatedContent.error) return sendJson(response, 400, { error: updatedContent.error })
      const comment = {
        ...updatedContent.content,
        updatedAt: new Date().toISOString(),
      }
      await writeStoredArray(commentFileForMap(mapId), comments.map((item) => item.id === commentId ? comment : item))
      broadcastEvent({ type: 'comment-changed', mapId, nodeId: comment.nodeId, action: 'updated', comment })
      return sendJson(response, 200, { comment })
    }

    if (commentItemRoute && request.method === 'DELETE') {
      const mapId = decodeURIComponent(commentItemRoute[1])
      const commentId = decodeURIComponent(commentItemRoute[2])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어는 댓글을 삭제할 수 없습니다.' })
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const comments = await listComments(mapId)
      const comment = comments.find((item) => item.id === commentId)
      if (!comment) return sendJson(response, 404, { error: '댓글을 찾을 수 없습니다.' })
      if (!canEdit(user) && comment.author.id !== user.id) {
        return sendJson(response, 403, { error: '자신이 작성한 댓글만 삭제할 수 있습니다.' })
      }
      validateCommentCondition(mapId, comment, await readJsonBody(request), 'delete', comments, user.id)
      const deletedIds = new Set([commentId])
      let foundDescendant = true
      while (foundDescendant) {
        foundDescendant = false
        for (const item of comments) {
          if (item.parentId && deletedIds.has(item.parentId) && !deletedIds.has(item.id)) {
            deletedIds.add(item.id)
            foundDescendant = true
          }
        }
      }
      await writeStoredArray(commentFileForMap(mapId), comments.filter((item) => !deletedIds.has(item.id)))
      await Promise.all(users.map((recipient) => withResources([`notification:${recipient.id}`], () => storageChanges.run(async () => {
        const notifications = await listNotifications(recipient.id)
        const removedIds = notifications.filter((notification) => deletedIds.has(notification.commentId)).map((notification) => notification.id)
        if (removedIds.length === 0) return
        await writeStoredArray(notificationFileForUser(recipient.id), notifications.filter((notification) => !deletedIds.has(notification.commentId)))
        broadcastEvent({ type: 'notifications-removed', userId: recipient.id, notificationIds: removedIds }, (client) => client.user.id === recipient.id)
      }))))
      broadcastEvent({ type: 'comment-changed', mapId, nodeId: comment.nodeId, action: 'deleted', commentIds: [...deletedIds] })
      return sendJson(response, 200, { deletedIds: [...deletedIds] })
    }

    const commentsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/comments$/)
    if (commentsRoute) {
      const mapId = decodeURIComponent(commentsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })

      if (request.method === 'GET') {
        const nodeId = String(url.searchParams.get('nodeId') ?? '').slice(0, 120)
        const comments = await listComments(mapId, nodeId || undefined)
        const includeDetail = url.searchParams.get('includeDetail') !== 'false'
        const responseComments = comments.map((comment) => commentForResponse(comment, includeDetail))
        const limitValue = url.searchParams.get('limit')
        if (limitValue === null) return sendJson(response, 200, { comments: responseComments })
        const offset = Math.max(0, Number.parseInt(url.searchParams.get('offset') ?? '0', 10) || 0)
        const limit = Math.min(100, Math.max(1, Number.parseInt(limitValue, 10) || 50))
        const order = url.searchParams.get('order') === 'asc' ? 'asc' : 'desc'
        const ordered = order === 'asc' ? responseComments : [...responseComments].reverse()
        const page = ordered.slice(offset, offset + limit)
        const nextOffset = offset + page.length
        return sendJson(response, 200, {
          comments: page,
          total: responseComments.length,
          offset,
          limit,
          order,
          hasMore: nextOffset < comments.length,
          nextOffset: nextOffset < comments.length ? nextOffset : null,
        })
      }

      if (request.method === 'POST') {
        if (isPublicViewer(user)) return sendJson(response, 403, { error: '공개 뷰어는 댓글을 작성할 수 없습니다.' })
        const body = await readJsonBody(request)
        const nodeId = String(body.nodeId ?? '').slice(0, 120)
        const node = map.nodes.find((item) => item.id === nodeId)
        if (!node) return sendJson(response, 400, { error: '댓글을 남길 노드를 찾을 수 없습니다.' })
        const createdContent = createCommentContent(body)
        if (createdContent.error) return sendJson(response, 400, { error: createdContent.error })
        const comments = await listComments(mapId)
        const requestedParentId = typeof body.parentId === 'string' ? body.parentId : null
        const requestedParent = requestedParentId ? comments.find((item) => item.id === requestedParentId && item.nodeId === nodeId) : null
        if (requestedParentId && !requestedParent) return sendJson(response, 400, { error: '답글을 남길 댓글을 찾을 수 없습니다.' })
        const parent = requestedParent ? comments.find((item) => item.id === (requestedParent.parentId ?? requestedParent.id)) ?? requestedParent : null
        const comment = {
          id: `comment-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`,
          mapId,
          nodeId,
          ...createdContent.content,
          parentId: parent?.id ?? null,
          resolvedAt: null,
          resolvedBy: null,
          reactions: {},
          createdAt: new Date().toISOString(),
          author: publicUser(user),
        }
        await writeStoredArray(commentFileForMap(mapId), [...comments, comment])
        const notificationSummary = comment.summary ?? comment.text
        const mentionSource = [notificationSummary, comment.detail].filter(Boolean).join('\n')
        const mentionedIds = new Set(mentionedUsers(mentionSource).map((candidate) => candidate.id))
        const notificationResults = await Promise.allSettled(users
          .filter((recipient) => recipient.id !== user.id && recipient.active !== false && !isPublicViewer(recipient))
          .map((recipient) => createNotification(recipient, {
            type: mentionedIds.has(recipient.id) ? 'mention' : parent?.author.id === recipient.id ? 'reply' : 'comment',
            mapId,
            mapTitle: map.title,
            nodeId,
            nodeLabel: node.data.label,
            commentId: comment.id,
            message: notificationSummary.slice(0, 180),
            actor: publicUser(user),
          })))
        reportRejectedSideEffects(notificationResults, 'Comment notification creation')
        broadcastEvent({ type: 'comment-changed', mapId, nodeId, action: 'created', comment })
        return sendJson(response, 201, { comment })
      }
    }

    const revisionRestoreRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/history\/([^/]+)\/restore$/)
    if (revisionRestoreRoute && request.method === 'POST') {
      const mapId = decodeURIComponent(revisionRestoreRoute[1])
      const revisionId = decodeURIComponent(revisionRestoreRoute[2])
      if (!isValidMapId(mapId) || !isValidRevisionId(revisionId)) return sendJson(response, 400, { error: '올바르지 않은 변경 이력 요청입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 이전 버전을 복원할 수 없습니다.' })
      const current = await readMap(mapId)
      if (!current || current.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const revision = await readMapRevision(mapId, revisionId)
      if (!revision) return sendJson(response, 404, { error: '변경 이력을 찾을 수 없습니다.' })
      const body = await readJsonBody(request)
      assertReplacementConditions(current, body, revision.map)
      await writeDailyBackup(current, user, 'before-history-restore')
      await archiveMapRevision(current, user, 'history-restore')
      const map = {
        id: mapId,
        title: normalizeTitle(revision.map.title, current.title),
        color: normalizeMapColor(revision.map.color, current.color),
        nodes: revision.map.nodes,
        edges: revision.map.edges,
        createdAt: current.createdAt ?? revision.map.createdAt ?? null,
        createdBy: current.createdBy ?? revision.map.createdBy ?? null,
        updatedAt: new Date().toISOString(),
        updatedBy: publicUser(user),
        version: (current.version ?? 1) + 1,
        restoredFrom: revisionId,
      }
      await writeStoredMap(mapId, map)
      broadcastMapChange(request, mapId, 'history-restored', user)
      const historyPage = await listMapRevisions(mapId)
      return sendJson(response, 200, {
        map,
        summary: mapSummary(map),
        revisions: historyPage.revisions,
        historyHasMore: historyPage.hasMore,
        historyNextOffset: historyPage.nextOffset,
      })
    }

    const dailyBackupRestoreRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/backups\/daily\/(\d{4}-\d{2}-\d{2})\/restore$/)
    if (dailyBackupRestoreRoute && request.method === 'POST') {
      const mapId = decodeURIComponent(dailyBackupRestoreRoute[1])
      const date = dailyBackupRestoreRoute[2]
      if (!isValidMapId(mapId) || !isValidDailyBackupDate(date)) return sendJson(response, 400, { error: '올바르지 않은 일일 백업 요청입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 일일 백업을 복원할 수 없습니다.' })
      const current = await readMap(mapId)
      if (!current || current.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const backup = await readDailyBackup(mapId, date)
      if (!backup) return sendJson(response, 404, { error: '일일 백업을 찾을 수 없습니다.' })
      const body = await readJsonBody(request)
      assertReplacementConditions(current, body, backup.map)
      await writeDailyBackup(current, user, 'before-daily-restore')
      await archiveMapRevision(current, user, 'daily-backup-restore')
      const map = {
        id: mapId,
        title: normalizeTitle(backup.map.title, current.title),
        color: normalizeMapColor(backup.map.color, current.color),
        nodes: backup.map.nodes,
        edges: backup.map.edges,
        createdAt: current.createdAt ?? backup.map.createdAt ?? null,
        createdBy: current.createdBy ?? backup.map.createdBy ?? null,
        updatedAt: new Date().toISOString(),
        updatedBy: publicUser(user),
        version: (current.version ?? 1) + 1,
        restoredFromDailyBackup: date,
      }
      await writeStoredMap(mapId, map)
      broadcastMapChange(request, mapId, 'daily-backup-restored', user)
      const historyPage = await listMapRevisions(mapId)
      return sendJson(response, 200, {
        map,
        summary: mapSummary(map),
        dailyBackups: await listDailyBackups(mapId),
        revisions: historyPage.revisions,
        historyHasMore: historyPage.hasMore,
        historyNextOffset: historyPage.nextOffset,
      })
    }

    const dailyBackupPreviewRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/backups\/daily\/(\d{4}-\d{2}-\d{2})\/preview$/)
    if (dailyBackupPreviewRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(dailyBackupPreviewRoute[1])
      const date = dailyBackupPreviewRoute[2]
      if (!isValidMapId(mapId) || !isValidDailyBackupDate(date)) return sendJson(response, 400, { error: '올바르지 않은 일일 백업 요청입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const backup = await readDailyBackup(mapId, date)
      if (!backup) return sendJson(response, 404, { error: '일일 백업을 찾을 수 없습니다.' })
      return sendJson(response, 200, {
        backup: {
          ...dailyBackupSummary(backup),
          map: backup.map,
        },
      })
    }

    const dailyBackupsRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/backups\/daily$/)
    if (dailyBackupsRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(dailyBackupsRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      return sendJson(response, 200, { dailyBackups: await listDailyBackups(mapId) })
    }

    const historyRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/history$/)
    if (historyRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(historyRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const map = await readMap(mapId)
      if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 50)
      if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        return sendJson(response, 400, { error: '변경 이력 조회 범위가 올바르지 않습니다.' })
      }
      return sendJson(response, 200, await listMapRevisions(mapId, { offset, limit }))
    }

    const restoreRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/restore$/)
    if (restoreRoute && request.method === 'POST') {
      const mapId = decodeURIComponent(restoreRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 문서를 복원할 수 없습니다.' })
      const map = await restoreMap(mapId, user)
      if (!map) return sendJson(response, 404, { error: '휴지통에서 문서를 찾을 수 없습니다.' })
      const maps = await listMaps()
      const documentLayout = await reconcileDocumentLayout(maps.map((item) => item.id))
      broadcastMapChange(request, mapId, 'trash-restored', user)
      return sendJson(response, 200, {
        map,
        summary: mapSummary(map),
        maps,
        documentLayout,
        trash: await listMaps({ trashedOnly: true }),
      })
    }

    const aiConversationWorkStatesRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/ai-conversation-work-states$/)
    if (aiConversationWorkStatesRoute && request.method === 'GET') {
      const mapId = decodeURIComponent(aiConversationWorkStatesRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      const requestedCardIds = url.searchParams.getAll('cardId').map((cardId) => cardId.trim()).filter(Boolean)
      if (requestedCardIds.length > 200 || requestedCardIds.some((cardId) => cardId.length > 120)) {
        return sendJson(response, 400, { error: '조회할 카드 ID가 올바르지 않습니다.' })
      }
      const result = await aiConversationWorkStates(mapId, requestedCardIds)
      if (!result) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
      if (result.error === 'CARD_NOT_FOUND') {
        return sendJson(response, 404, {
          error: '카드를 찾을 수 없습니다.',
          missingCardIds: result.missingCardIds,
        })
      }
      return sendJson(response, 200, result)
    }

    const crossDocumentCardMoveRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/cards\/([^/]+)\/move$/)
    if (crossDocumentCardMoveRoute && request.method === 'POST') {
      const sourceMapId = decodeURIComponent(crossDocumentCardMoveRoute[1])
      const cardId = decodeURIComponent(crossDocumentCardMoveRoute[2])
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendCardMoveResponse(response, 403, { error: '뷰어는 카드를 다른 문서로 이동할 수 없습니다.' })
      const body = await readJsonBody(request)
      const targetMapId = String(body.targetMapId ?? '').trim()
      const targetParentCardId = String(body.targetParentCardId ?? body.newParentCardId ?? '').trim()
      if (!isValidMapId(sourceMapId) || !isValidMapId(targetMapId)
        || !cardId || cardId.length > 120 || !targetParentCardId || targetParentCardId.length > 120
        || (body.cardIds !== undefined && (!Array.isArray(body.cardIds) || !body.cardIds.includes(cardId)))) {
        return sendCardMoveResponse(response, 400, {
          error: '원본·대상 문서 ID와 이동할 카드·새 상위 카드 ID를 확인하세요.',
          code: 'CARD_MOVE_INVALID_REQUEST',
        })
      }
      const result = await moveCardAcrossDocuments({
        sourceMapId,
        cardId,
        cardIds: body.cardIds,
        targetMapId,
        targetParentCardId,
        targetPosition: body.targetPosition,
        sourceVersion: Number(body.sourceVersion),
        targetVersion: Number(body.targetVersion),
        user,
      })
      const changedMapIds = [...new Set([
        sourceMapId,
        targetMapId,
        ...result.operation.updatedReferenceMapIds,
      ])]
      for (const mapId of changedMapIds) broadcastMapChange(request, mapId, 'cross-document-card-move', user)
      const movedCard = result.targetMap.nodes.find((node) => node.id === cardId)
      const responseMode = body.responseMode === 'full' ? 'full' : 'affected'
      return sendCardMoveResponse(response, 200, {
        responseMode,
        atomic: true,
        operation: result.operation,
        sourceDocument: mapSummary(result.sourceMap),
        targetDocument: mapSummary(result.targetMap),
        sourceMapId,
        targetMapId,
        movedCardId: cardId,
        movedRootCardIds: result.operation.movedRootCardIds,
        movedCardIds: result.operation.movedCardIds,
        card: movedCard,
        accessUrl: `${publicBaseUrl}/mindmap/${encodeURIComponent(targetMapId)}/${encodeURIComponent(cardId)}`,
        hierarchy: {
          previousParentCardId: result.operation.previousParentCardId,
          newParentCardId: targetParentCardId,
        },
        ...(responseMode === 'full' ? { sourceMap: result.sourceMap, targetMap: result.targetMap } : {}),
      })
    }

    const mapContentPatchRoute = url.pathname.match(/^\/api\/maps\/([^/]+)\/content-patch$/)
    if (mapContentPatchRoute && request.method === 'PATCH') {
      const mapId = decodeURIComponent(mapContentPatchRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return
      if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 마인드맵을 변경할 수 없습니다.' })
      const existing = await readMap(mapId)
      const body = await readJsonBody(request)
      if (existing && body.preconditions) assertLifecycle(existing, body.preconditions.lifecycleVersion)
      if (!existing || existing.trashedAt || existing.archivedAt) {
        return sendJson(response, 404, { error: '활성 마인드맵을 찾을 수 없습니다.' })
      }
      const baseVersion = Number(body.baseVersion)
      if (!Number.isInteger(baseVersion) || baseVersion < 1) {
        return sendJson(response, 400, { error: '현재 문서 버전을 입력해 주세요.' })
      }
      if (body.preconditions === undefined && baseVersion !== existing.version) {
        return sendJson(response, 409, {
          error: '다른 사용자가 먼저 문서를 변경했습니다.', code: 'VERSION_CONFLICT',
          map: existing, summary: mapSummary(existing),
          reasonCode: 'READ_DEPENDENCY_CHANGED', outcome: 'not-applied', retryable: false,
          conflicts: [{ resource: mapId, field: 'version', expected: baseVersion, current: existing.version, kind: 'READ_DEPENDENCY_CHANGED' }],
        })
      }
      let patchedMap
      try {
        validateTextOperations(existing, body.patch, body.textOperations)
        const current = body.preconditions ? (await resolveReferencesForMap(existing)).map : existing
        const patch = validateContentPreconditions(current, body)
        patchedMap = applyMapContentPatch(existing, patch)
      } catch (error) {
        if (error instanceof MapContentPatchError) return sendJson(response, 400, { error: error.message, code: error.code })
        throw error
      }
      if (!isValidMap(patchedMap)) {
        return sendJson(response, 400, { error: '올바르지 않은 마인드맵 데이터입니다.' })
      }
      assertConversationContentAccess(user, existing, patchedMap)
      const normalizedIncomingMap = reconcileSharedKnowledgeReviews(existing, normalizeMapForPersistence(patchedMap))
      const contentChanged = JSON.stringify({ nodes: existing.nodes, edges: existing.edges }) !== JSON.stringify(normalizedIncomingMap)
      if (!contentChanged) return sendJson(response, 200, { map: existing, summary: mapSummary(existing) })
      const suppressedWorkNotificationNodeIds = new Set(
        (Array.isArray(body.suppressWorkNotificationNodeIds) ? body.suppressWorkNotificationNodeIds : [])
          .filter((nodeId) => typeof nodeId === 'string' && normalizedIncomingMap.nodes.some((node) => node.id === nodeId))
          .slice(0, 100),
      )
      let map
      try {
        map = await saveMap(mapId, normalizedIncomingMap, user, undefined, undefined, 'content', { expectedVersion: existing.version })
      } catch (error) {
        if (error?.code !== 'VERSION_CONFLICT') throw error
        const latest = await readMap(mapId)
        return sendJson(response, 409, {
          error: '다른 사용자가 먼저 문서를 변경했습니다.', code: 'VERSION_CONFLICT',
          map: latest, summary: mapSummary(latest),
        })
      }
      await createWorkChangeNotifications(existing, map, user, suppressedWorkNotificationNodeIds)
      await createWaitingReleaseNotifications(existing, map, user, { includeActor: hasValidIntegrationBearer(request) })
      broadcastMapChange(request, mapId, 'content', user)
      return sendJson(response, 200, { map, summary: mapSummary(map) })
    }

    const mapRoute = url.pathname.match(/^\/api\/maps\/([^/]+)$/)
    if (mapRoute) {
      const mapId = decodeURIComponent(mapRoute[1])
      if (!isValidMapId(mapId)) return sendJson(response, 400, { error: '올바르지 않은 문서 ID입니다.' })
      const user = requireUser(request, response)
      if (!user) return

      if (request.method === 'GET' && (url.searchParams.has('readCard') || url.searchParams.has('mcpView'))) {
        return readSelectedDocument(request, response, mapId, url)
      }
      if (request.method === 'GET') {
        const map = await requestTiming.measure('readMapMs', () => readMap(mapId))
        if (!map || map.trashedAt) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
        const resolved = await requestTiming.measure('referencesMs', () => resolveReferencesForMap(map))
        const delegationOrigin = await resolveOrRememberDelegationSource(integrationRequestScope(request), mapId, map)
        const documentGroups = await requestTiming.measure('groupsMs', () => readDocumentGroupsSnapshot([mapId]))
        return sendJson(response, 200, {
          map: resolved.map,
          ...documentGroupFields(documentGroups[0]),
          documentGroups,
          referenceCommentStats: resolved.referenceCommentStats,
          unresolvedReferenceNodeIds: resolved.unresolvedReferenceNodeIds,
          ...(delegationOrigin ? { delegationOrigin } : {}),
        })
      }

      if (request.method === 'PUT') {
        if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 마인드맵을 변경할 수 없습니다.' })
        const existing = await readMap(mapId)
        if (existing?.trashedAt) return sendJson(response, 409, { error: '휴지통에 있는 문서는 변경할 수 없습니다.' })
        const body = await readJsonBody(request)
        if (!isValidMap(body.map)) return sendJson(response, 400, { error: '올바르지 않은 마인드맵 데이터입니다.' })
        assertConversationContentAccess(user, existing, body.map)
        const normalizedIncomingMap = reconcileSharedKnowledgeReviews(existing, normalizeMapForPersistence(body.map))
        if (existing && body.force !== true) assertReplacementConditions(existing, body)
        else if (existing && body.baseLifecycleVersion !== undefined) assertLifecycle(existing, body.baseLifecycleVersion)
        const contentChanged = !existing || JSON.stringify({ nodes: existing.nodes, edges: existing.edges }) !== JSON.stringify({
          nodes: normalizedIncomingMap.nodes,
          edges: normalizedIncomingMap.edges,
        })
        if (!contentChanged && existing) return sendJson(response, 200, { map: existing, summary: mapSummary(existing) })
        const suppressedWorkNotificationNodeIds = new Set(
          (Array.isArray(body.suppressWorkNotificationNodeIds) ? body.suppressWorkNotificationNodeIds : [])
            .filter((nodeId) => typeof nodeId === 'string' && body.map.nodes.some((node) => node.id === nodeId))
            .slice(0, 100),
        )
        const map = await saveMap(mapId, normalizedIncomingMap, user, undefined, undefined, 'content')
        await createWorkChangeNotifications(existing, map, user, suppressedWorkNotificationNodeIds)
        await createWaitingReleaseNotifications(existing, map, user, {
          includeActor: hasValidIntegrationBearer(request),
        })
        if (contentChanged) broadcastMapChange(request, mapId, 'content', user)
        return sendJson(response, 200, { map, summary: mapSummary(map) })
      }

      if (request.method === 'PATCH') {
        if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 문서 정보를 변경할 수 없습니다.' })
        const existing = await readMap(mapId)
        if (!existing) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
        if (existing?.trashedAt) return sendJson(response, 409, { error: '휴지통에 있는 문서는 변경할 수 없습니다.' })
        const body = await readJsonBody(request)
        const hasTitle = typeof body.title === 'string'
        const hasColor = typeof body.color === 'string'
        if (!hasTitle && !hasColor) return sendJson(response, 400, { error: '변경할 문서 정보를 입력해 주세요.' })
        const baseVersion = Number(body.baseVersion)
        if (Number.isInteger(baseVersion) && baseVersion !== existing.version && body.force !== true) {
          return sendJson(response, 409, {
            error: '다른 사용자가 먼저 문서 정보를 변경했습니다.',
            code: 'VERSION_CONFLICT',
            map: existing,
            summary: mapSummary(existing),
          })
        }
        const title = hasTitle ? normalizeTitle(body.title, '') : existing.title
        if (!title) return sendJson(response, 400, { error: '문서 이름을 입력해 주세요.' })
        if (hasColor && !mapColors.includes(body.color)) return sendJson(response, 400, { error: '올바르지 않은 문서 색상입니다.' })
        const nextColor = hasColor ? body.color : existing.color
        const metadataChanged = title !== existing.title || nextColor !== existing.color
        const map = await saveMap(
          mapId,
          { nodes: existing.nodes, edges: existing.edges },
          user,
          title,
          nextColor,
          hasTitle && hasColor ? 'metadata' : hasTitle ? 'rename' : 'color',
        )
        if (metadataChanged) broadcastMapChange(request, mapId, hasTitle && hasColor ? 'metadata' : hasTitle ? 'rename' : 'color', user)
        return sendJson(response, 200, { map, summary: mapSummary(map) })
      }

      if (request.method === 'DELETE') {
        if (!canEdit(user)) return sendJson(response, 403, { error: '뷰어는 문서를 휴지통으로 이동할 수 없습니다.' })
        const body = await readJsonBody(request)
        return await groupProjects.exclusive(async () => {
        groupProjects.assertCanTrash(mapId)
        const maps = await listMaps()
        if (maps.length <= 1) return sendJson(response, 409, { error: '마지막 문서는 휴지통으로 이동할 수 없습니다.' })
        await documentTrashReview.assertReviewed(mapId, body?.referenceVersion)
        const map = await trashMap(mapId, user)
        if (!map) return sendJson(response, 404, { error: '마인드맵을 찾을 수 없습니다.' })
        const remainingMaps = maps.filter((item) => item.id !== mapId)
        const documentLayout = await reconcileDocumentLayout(remainingMaps.map((item) => item.id))
        broadcastMapChange(request, mapId, 'trashed', user)
        return sendJson(response, 200, {
          trashedId: mapId,
          maps: await listMaps(),
          documentLayout,
          trash: await listMaps({ trashedOnly: true }),
        })
        })
      }
    }

    if (request.method === 'GET' && !url.pathname.startsWith('/api/')) {
      if (await serveStatic(request, response, url.pathname)) return
    }

    return sendJson(response, 404, { error: '요청한 경로를 찾을 수 없습니다.' })
  } catch (error) {
    throwIfRuntimeStopping(error, runtimeLifecycle.signal)
    if (error.storageResourceError) throw error
    if (error?.conversationConnectionError) return sendJson(response, error.status, { error: error.message, code: error.code })
    if (error instanceof ContentConditionError) return sendJson(response, error.status, { error: error.message, code: error.code, ...error.details })
    if (error instanceof DocumentTrashReviewError) return sendJson(response, error.status, {
      error: error.message, code: error.code, ...(error.preview ? { preview: error.preview } : {}),
    })
    if (error instanceof AiDelegationStatusLookupError) return sendJson(response, error.status, error.responseBody())
    if (error instanceof CrossDocumentCardMoveError) return sendJson(response, error.status, {
      error: error.message,
      code: error.code,
      ...(error.details ? { details: error.details } : {}),
    })
    if (error?.reconstructionError) return sendJson(response, error.status, { error: error.message, code: error.code, ...(error.details ? { details: error.details } : {}),
      ...(error.code === 'DOCUMENT_ARCHIVED' ? { reasonCode: 'LIFECYCLE_CONFLICT', outcome: 'not-applied', retryable: false,
        conflicts: [{ resource: 'document', field: 'lifecycle', kind: 'LIFECYCLE_CONFLICT', expected: 'active', current: 'unavailable' }] } : {}) })
    if (error?.groupProjectError) return sendJson(response, error.status, { error: error.message })
    if (error?.message === 'PAYLOAD_TOO_LARGE') return sendJson(response, 413, { error: '요청 데이터가 너무 큽니다.' })
    if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'JSON 형식이 올바르지 않습니다.' })
    console.error(error)
    return sendJson(response, 500, { error: '서버 오류가 발생했습니다.' })
  } finally {
    if (delegationActionId) aiDelegationActions.delete(delegationActionId)
  }
})))

runtimeLifecycle.interval(() => {
  broadcastEvent({ type: 'heartbeat', sentAt: new Date().toISOString() })
}, eventHeartbeatIntervalMs, 'Event heartbeat')

runtimeLifecycle.interval(() => refreshVisibleAiConversationRuntimes(), aiConversationRuntimePollIntervalMs, 'AI conversation runtime poll')

runtimeLifecycle.interval(() => pollAiDelegations(), aiDelegationPollIntervalMs, 'AI delegation poll')
runtimeLifecycle.interval(() => trackStorageBackground(async () => {
  for (const record of [...storageJournal.records.values()]) if (storageJournal.pending(record).length) await storageChanges.resumeEffects(record)
  await storageJournal.cleanup()
}), 60_000, 'Storage journal effects')
runtimeLifecycle.interval(() => cleanupCompletedAiHistory(), 15 * 60_000, 'Completed AI history cleanup')

runtimeLifecycle.interval(() => {
  for (const delegation of aiDelegations.values()) if (integrationRecoveryPending(delegation)) startIntegrationRecovery(delegation.id)
}, aiDelegationPollIntervalMs, 'AI integration recovery queue')

// 결과 보존 반환 요청이 끊기거나 저장 기한을 넘겨 위임 종료만 빠진 경우, 재시작을 기다리지 않고 반환 receipt로 종료를 대사한다.
runtimeLifecycle.interval(() => trackStorageBackground(() => reconcilePreservedReleaseDelegationClosures()),
  aiDelegationPollIntervalMs, 'AI delegation preserved release closure')

runtimeLifecycle.interval(() => pollGroupDocumentInstructions(), aiDelegationPollIntervalMs, 'Group document instruction poll')
runtimeLifecycle.interval(() => cardConversationStarts.poll(), 3_000, 'Card conversation start poll')

runtimeLifecycle.interval(() => doorayResponses.poll(), 3_000, 'Dooray response poll')

runtimeLifecycle.interval(() => ensureDailyBackups(), 60 * 60 * 1000, 'Daily backup scheduler')

// 제한 시간을 넘긴 서브 머신 요청을 재전달 없이 실패로 확정한다.
runtimeLifecycle.interval(() => {
  const expired = machineOperationQueue.sweep()
  if (expired > 0) console.warn(`[Machine operation sweep] ${expired}개 요청을 제한 시간 초과로 실패 처리했습니다.`)
}, 5_000, 'Machine operation sweep')

startupTiming.mark('moduleTail')
server.listen(port, host, () => {
  resolveRuntimeReady()
  startupTiming.mark('listen')
  console.log(`[Mind & Progress API] http://${host}:${port}`)
  console.log(`[Mind & Progress Public] ${publicBaseUrl}`)
  console.log(`[Startup timing] ${JSON.stringify(startupTiming.summary())}`)
  if (workspacePoolStartupRecoveryReady) {
    void trackStorageBackground(() => reconcileAiDelegationWorkspaceLeasesAfterListen()).catch((error) => {
      console.warn('[AI workspace pool post-listen recovery]', error)
    })
  }
  void trackStorageBackground(() => recoverLinkedConversationAttributions()).catch((error) => {
    console.warn('[AI conversation attribution startup recovery]', error)
  })
})
