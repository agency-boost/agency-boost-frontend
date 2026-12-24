import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIVATION_NOTE_MAX, ITEM_NOTE_MAX, START_DATE_BACK_DAYS } from './activation';
import { INVITEES_MAX, NOTES_MAX, PEOPLE_PAGE, TITLE_MAX, TRIP_DAYS_MAX } from './calendar';
import { LEADER_NOTE_MAX } from './coaching';
import { PRODUCT_DESCRIPTION_MAX } from './tenant-config';
import { PDF_MAX_BYTES } from './recruitment-pitch';
import { ALLOWED as TRAINING_ALLOWED } from '@/components/module-content';
import { COMMISSION_MAX_YEARS, OBJECTIONS_MAX, PRODUCT_CURRENCIES, PROPOSAL_LIMITS } from './admin';
import { LEAD_AGE_MAX, LEAD_AGE_MIN } from './leads';
import { PROPOSAL_ITEMS_MAX, PROPOSAL_RECALC_MS } from './proposals';
import { RATE_TEST_PROFILES } from './product-data';
import { INBOX_PAGE_SIZE, POPOVER_PAGE_SIZE } from './notifications';
import { INVITE_NAME_MAX } from './invites';
import { DEFAULT_LANGUAGE, LANGUAGE_LIVE, LANGUAGES } from '@/i18n/language';

/**
 * P3.1-T11 AC-4. The frontend declares its own copy of every response shape, and until
 * this existed nothing checked that the two agreed.
 *
 * **The direction is deliberate.** A field the frontend declares and the API does not
 * send arrives as `undefined` and renders as a blank cell — the exact failure
 * the project's rules describe, where each half passes its own
 * tests against a contract the other does not implement. A field the API sends and the
 * frontend ignores is harmless. So this asserts **frontend ⊆ document**, and says nothing
 * about the other way round.
 *
 * It reads the committed `openapi.json`, which the backend's CI already checks is in step
 * with its code. A route renamed on one side therefore fails here rather than in
 * somebody's browser.
 */

const OPENAPI = join(__dirname, '..', '..', '..', 'backend', 'openapi.json');

interface Doc {
  paths: Record<string, Record<string, {
    operationId?: string;
    parameters?: { name: string; in: string; schema?: Schema }[];
    responses: Record<string, { content?: Record<string, { schema?: Schema }> }>;
  }>>;
  components: { schemas: Record<string, Schema> };
}
interface Schema {
  $ref?: string;
  type?: string;
  maxLength?: number;
  maxItems?: number;
  description?: string;
  maximum?: number;
  default?: unknown;
  nullable?: boolean;
  enum?: unknown[];
  required?: string[];
  items?: Schema;
  properties?: Record<string, Schema>;
}

const doc = JSON.parse(readFileSync(OPENAPI, 'utf8')) as Doc;

/** The property names a documented schema carries, following one `$ref` or array wrapper. */
function propertiesOf(name: string): string[] {
  const schema = doc.components.schemas[name];
  if (!schema?.properties) throw new Error(`no schema named ${name} in openapi.json`);
  return Object.keys(schema.properties);
}

/** The fields one of our own interfaces declares, read from the source rather than the type. */
function declaredFields(file: string, name: string): string[] {
  const src = readFileSync(join(__dirname, file), 'utf8');
  const body = new RegExp(`export interface ${name} \\{([^}]*)\\}`, 's').exec(src);
  if (!body) throw new Error(`no interface ${name} in ${file}`);
  return [...body[1].matchAll(/^\s{2}(\w+)\??:/gm)].map((m) => m[1]);
}

/**
 * Ours → theirs. Every entry is a shape a screen reads straight off a response, so a
 * mismatch is something a person would see.
 */
const PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['admin.ts', 'Kpm', 'KpmViewDto'],
  // P13.2-T3: the offices list and its dialog read the subscription, Leaders used and the state off
  // the row; one renamed on the server would draw a blank column.
  ['admin.ts', 'TenantSubscription', 'KpmSubscriptionDto'],
  ['admin.ts', 'TenantAdminFields', 'KpmAdminViewDto'],
  // P4-T25: `displayUnit` is read by every benchmark on screen, and a missing one renders
  // a success rate as `0.15` rather than as a blank.
  ['tenant-config.ts', 'RatioRow', 'RatioDefinitionDto'],
  // Phase 14 (OD-136): the office's Products screen reads the description's draft off the shelf, and
  // the approvals queue reads what agents are served — the description among it — off the effective read.
  ['tenant-config.ts', 'KpmProductRow', 'KpmProductDto'],
  ['tenant-config.ts', 'EffectiveScript', 'EffectiveScriptDto'],
  ['admin.ts', 'Company', 'CompanyResponseDto'],
  // P5-T12: the template screen reads `officesUnrecorded` straight off this response.
  ['admin.ts', 'CompanyTemplate', 'CompanyTemplateDto'],
  // P13.2-T6: the template picker and *Start from* read every template's name, default, status and
  // office count off this row (ADR-0115 §3).
  ['admin.ts', 'NamedTemplate', 'NamedTemplateDto'],
  ['admin.ts', 'DroppedSetting', 'DroppedSettingDto'],
  ['admin.ts', 'TemplateOrigin', 'TemplateOriginDto'],
  ['admin.ts', 'CompanyCard', 'CompanyCardDto'],
  ['admin.ts', 'OrgLevel', 'OrgLevelRowDto'],
  ['admin.ts', 'KpmRequestRow', 'KpmRequestRowDto'],
  // ADR-0157: a leader past the office's limit, read by the office and by AgencyBoost's queue alike.
  ['leader-limit-requests.ts', 'LeaderLimitRequestRow', 'LeaderLimitRequestRowDto'],
  ['admin.ts', 'PlatformAdminRow', 'PlatformAdminRowDto'],
  // P19.15-T4 (ADR-0260): *Kelola data produk*, *Perubahan oleh pengelola*, and the companies *Data produk* opens.
  ['product-data-grants.ts', 'ProductDataGrantRow', 'ProductDataGrantRowDto'],
  ['product-data-grants.ts', 'GrantCompany', 'GrantCompanyDto'],
  ['product-data-grants.ts', 'ProductDataChange', 'ProductDataChangeRowDto'],
  ['product-data-grants.ts', 'ProductDataChangesPage', 'ProductDataChangesPageDto'],
  ['product-data-grants.ts', 'ReadableCompany', 'ReadableCompanyDto'],
  // P19.2-T2 AC-6: the audit page — a group is its newest row with its count, and the page carries the cursor and the
  // chips' options. `AuditEntry`'s fields are the group's (`AuditGroupDto` extends the row).
  ['admin.ts', 'AuditEntry', 'AuditGroupDto'],
  ['admin.ts', 'AuditGroupSpan', 'AuditGroupDto'],
  ['admin.ts', 'AuditPage', 'AuditPageDto'],
  ['admin.ts', 'AuditPageInfo', 'AuditPageInfoDto'],
  ['admin.ts', 'AuditFacets', 'AuditFacetsDto'],
  ['admin.ts', 'AuditActor', 'AuditActorDto'],
  ['org.ts', 'Member', 'DirectoryMemberDto'],
  ['org.ts', 'MemberPage', 'DirectoryPageDto'],
  ['org.ts', 'TeamMember', 'TeamMemberDto'],
  ['org.ts', 'RoleChangeEntry', 'RoleChangeEntryDto'],
  // ADR-0270: the informal groups on ABs, which replaced the group list (`GroupSummary`) on both sides.
  ['informal-groups.ts', 'InformalGroupsView', 'InformalGroupsViewDto'],
  ['informal-groups.ts', 'InformalGroup', 'InformalGroupRowDto'],
  ['informal-groups.ts', 'InformalGroupAb', 'InformalGroupAbDto'],
  ['informal-groups.ts', 'InformalGroupCounts', 'InformalGroupCountsDto'],
  // P19.3-T4 (ADR-0205 §1): a member's four tiles.
  ['org.ts', 'MemberPerformance', 'MemberPerformanceDto'],
  ['join.ts', 'PendingRequest', 'PendingRequestDto'],
  ['join.ts', 'UntaggedMember', 'UntaggedMemberDto'],
  ['join.ts', 'MyLeaderCode', 'MyLeaderCodeDto'],
  // P18.8-T3 (ADR-0170): + Add agent, its invites, its transfers, and the banner an invite link opens.
  ['invites.ts', 'InviteView', 'InviteDto'],
  ['invites.ts', 'InviteList', 'InviteListDto'],
  ['invites.ts', 'SharedInvite', 'SharedInviteDto'],
  ['invites.ts', 'TransferView', 'TransferDto'],
  // The P18.8 exit review, M3: whoever asked is answered what they typed, a shape of its own.
  ['invites.ts', 'RequestedTransferView', 'RequestedTransferDto'],
  ['invites.ts', 'InviteBanner', 'InviteBannerDto'],
  ['invites.ts', 'PersonRef', 'TransferPersonDto'],
  ['notifications.ts', 'InboxItem', 'InboxItemDto'],
  // P12.1-T4: the pager reads `total`, `page` and `pageSize` straight off the page, and every row and
  // the badge read `readAt` and `unread` straight off a mark's answer.
  ['notifications.ts', 'InboxPage', 'InboxDto'],
  ['notifications.ts', 'ReadState', 'NotificationReadStateDto'],
  ['notifications.ts', 'ReadAllState', 'UnreadCountDto'],
  // P11-T6: the roster reads every one of these straight off `GET /coaching/coachees`, and a field
  // renamed on the server would otherwise pass both suites and draw blank cells.
  ['coaching.ts', 'Roster', 'CoachingRosterDto'],
  ['coaching.ts', 'RosterRow', 'RosterRowDto'],
  ['coaching.ts', 'RosterRung', 'RosterRungDto'],
  // P19.18-T5 (ADR-0271 §9): the roster grouped as the Unit Dashboard's — sections, team lines, the coaching status tile.
  ['coaching.ts', 'RosterSection', 'RosterSectionDto'],
  ['coaching.ts', 'RosterTeam', 'RosterTeamDto'],
  ['coaching.ts', 'RosterLeader', 'RosterLeaderDto'],
  ['coaching.ts', 'RosterCoachingStatus', 'RosterCoachingStatusDto'],
  ['coaching.ts', 'LastOneOnOne', 'RosterLastOneOnOneDto'],
  ['coaching.ts', 'RosterPerson', 'RosterPersonDto'],
  // P11-T7: the person shell's header reads these straight off `GET /coaching/coachees/:membershipId`.
  ['coaching.ts', 'Coachee', 'CoacheeDto'],
  ['coaching.ts', 'CoacheeDownline', 'CoacheeDownlineDto'],
  // P11-T8: the session workspace reads these straight off the lifecycle's routes.
  ['coaching.ts', 'SessionHistory', 'SessionHistoryDto'],
  ['coaching.ts', 'SessionCurrent', 'SessionCurrentDto'],
  ['coaching.ts', 'PastSession', 'SessionHistoryRowDto'],
  ['coaching.ts', 'CoachingSession', 'CoachingSessionDto'],
  ['coaching.ts', 'LastWeekRef', 'LastWeekRefDto'],
  ['coaching.ts', 'LastWeekItem', 'LastWeekItemDto'],
  ['coaching.ts', 'SessionLeadTag', 'SessionLeadTagDto'],
  ['coaching.ts', 'LeadAction', 'LeadActionDto'],
  ['coaching.ts', 'ActionItem', 'ActionItemDto'],
  ['coaching.ts', 'CoachingTip', 'TipDto'],
  ['coaching.ts', 'SessionDraftSaved', 'SessionDraftSavedDto'],
  // P11-T9: the Leader Notes tab reads the profile and the notes straight off their reads and saves.
  ['coaching.ts', 'CoachingProfile', 'CoachingProfileDto'],
  ['coaching.ts', 'CapabilityProfileCatalog', 'ProfileCatalogDto'],
  ['coaching.ts', 'CapabilityStageRow', 'CapabilityStageDto'],
  ['coaching.ts', 'CapabilityRow', 'CapabilityEntryDto'],
  ['coaching.ts', 'CapabilityGridRow', 'CapabilityGridDto'],
  ['coaching.ts', 'CoachingProfileSaved', 'CoachingProfileSavedDto'],
  ['coaching.ts', 'LeaderNotes', 'LeaderNotesDto'],
  ['coaching.ts', 'MyLeaderNote', 'LeaderNoteMineDto'],
  ['coaching.ts', 'LeaderNote', 'LeaderNoteOtherDto'],
  ['coaching.ts', 'LeaderNoteSaved', 'LeaderNoteSavedDto'],
  // P11-T10: the archive reads the snapshot and the earlier versions off the session read; the print
  // and `/coaching/me` read their own routes.
  ['coaching.ts', 'SessionSnapshot', 'SessionSnapshotDto'],
  ['coaching.ts', 'SnapshotGoal', 'SnapshotGoalDto'],
  ['coaching.ts', 'SnapshotPeriod', 'SnapshotPeriodDto'],
  ['coaching.ts', 'SnapshotSource', 'SnapshotSourceDto'],
  ['coaching.ts', 'SnapshotRatios', 'SnapshotRatiosDto'],
  ['coaching.ts', 'SnapshotRatioRow', 'SnapshotRatioRowDto'],
  ['coaching.ts', 'SnapshotActivity', 'SnapshotActivityDto'],
  ['coaching.ts', 'SnapshotTarget', 'SnapshotTargetDto'],
  ['coaching.ts', 'SnapshotSection', 'SnapshotSectionDto'],
  ['coaching.ts', 'SnapshotSectionRow', 'SnapshotSectionRowDto'],
  ['coaching.ts', 'EarlierVersion', 'EarlierVersionDto'],
  ['coaching.ts', 'SessionPrint', 'SessionPrintDto'],
  ['coaching.ts', 'PrintPerson', 'PrintPersonDto'],
  ['coaching.ts', 'PrintLastWeekItem', 'PrintLastWeekItemDto'],
  ['coaching.ts', 'PrintGoal', 'PrintGoalDto'],
  ['coaching.ts', 'PrintPeriod', 'PrintPeriodDto'],
  ['coaching.ts', 'PrintTip', 'PrintTipDto'],
  ['coaching.ts', 'PrintLeadAction', 'PrintLeadActionDto'],
  ['coaching.ts', 'PrintActionItem', 'PrintActionItemDto'],
  ['coaching.ts', 'MySessions', 'MySessionsDto'],
  ['coaching.ts', 'LedSession', 'LedSessionRowDto'],
  // P11-T8: the Activity card and its drill read the 7-day window off `GET /activity/summary`.
  ['activity.ts', 'ActivitySummary', 'ActivitySummaryDto'],
  ['activity.ts', 'SubPeriodTarget', 'ActivityWindowTargetDto'],
  ['activity.ts', 'ActivitySection', 'SectionChipDto'],
  ['activity.ts', 'ActivitySectionRow', 'SectionRowDto'],
  // P13.1-T9: the Activity Dashboard, the reader's own and coaching's *Activity* tab's, one body.
  ['activity.ts', 'ActivityDashboard', 'ActivityDashboardDto'],
  ['activity.ts', 'DashboardBucket', 'DashboardBucketDto'],
  ['activity.ts', 'DashboardSection', 'DashboardSectionDto'],
  ['activity.ts', 'DashboardType', 'DashboardTypeDto'],
  // P13.1-T5: *The gap*'s sentence reads its four numbers straight off `GET /summary`'s pace (ADR-0109).
  ['summary.ts', 'Pace', 'PaceDto'],
  ['summary.ts', 'PeriodFigures', 'MonthlyFiguresDto'],
  // P19.11-T4 (UX-12): *Bulanan*'s headline reads which figure is in force, and whether an upload lies beneath it.
  ['summary.ts', 'MonthRealised', 'MonthRealisedDto'],
  ['goals.ts', 'GoalMonthApe', 'GoalMonthApeResponseDto'],
  // P13.1-T4: `/leads` and the coaching session's *Leads* card read a lead straight off `/leads`.
  ['leads.ts', 'Lead', 'LeadResponseDto'],
  ['leads.ts', 'LeadContact', 'LeadContactDto'],
  ['leads.ts', 'LeadPage', 'LeadPageDto'],
  // UI V1, UI-105: one lead read by its id carries its moves, the lead sheet's *Riwayat*.
  ['leads.ts', 'LeadMove', 'LeadMoveDto'],
  // P19.7-T2 AC-12 (ADR-0221 §6): a lead's proposals on the card — how many, and the latest one's products.
  ['leads.ts', 'LeadProposals', 'LeadProposalsDto'],
  ['leads.ts', 'LeadLatestProposal', 'LeadLatestProposalDto'],
  // P19.11-T3 AC-1 (UX-9): the finished count and the one the card's proposal icon opens.
  ['leads.ts', 'LeadLatestDoneProposal', 'LeadLatestDoneProposalDto'],
  // P19.14-T1 AC-5 (ADR-0254 §4): the last client entered on the lead's proposals, what step 1 starts from.
  ['leads.ts', 'LeadProposalClient', 'LeadProposalClientDto'],
  ['leads.ts', 'LeadProposalClientDetails', 'ProposalClientDetailsDto'],
  // Phase 14: the Product Catalog, its drawer and the Sales Attack Plan read every one of these straight
  // off the field reads; a field renamed on the server would draw a blank card, block or verdict.
  ['product-catalog.ts', 'CatalogList', 'CatalogListDto'],
  ['product-catalog.ts', 'CatalogCard', 'CatalogCardDto'],
  ['product-catalog.ts', 'CatalogCategory', 'CatalogCategoryDto'],
  ['product-catalog.ts', 'CatalogProduct', 'CatalogProductDto'],
  ['product-catalog.ts', 'CatalogScript', 'CatalogScriptDto'],
  ['product-catalog.ts', 'CatalogDocument', 'CatalogDocumentDto'],
  // P19.4-T4 (ADR-0209 §3, §9): the objection cards and *Bisa ditambah*'s riders.
  ['product-catalog.ts', 'CatalogObjection', 'ObjectionDto'],
  ['product-catalog.ts', 'CatalogRider', 'CatalogRiderDto'],
  // The company's product as the Super Admin edits it (P19.4-T4): its own plan schema, the cards in it.
  ['admin.ts', 'Product', 'ProductResponseDto'],
  ['admin.ts', 'AttackPlan', 'DefaultAttackPlanDto'],
  ['admin.ts', 'ObjectionCard', 'ObjectionDto'],
  // P19.7-T1 (ADR-0225 §1): the product's proposal fields, as the Super Admin's *Proposal* section edits them.
  ['admin.ts', 'ProposalField', 'ProposalFieldDto'],
  ['admin.ts', 'ProposalOption', 'ProposalOptionDto'],
  ['admin.ts', 'PlanOption', 'PlanOptionDto'],
  ['admin.ts', 'PlanHighlight', 'PlanHighlightDto'],
  ['admin.ts', 'FaqEntry', 'FaqEntryDto'],
  ['admin.ts', 'PdfDetailBlock', 'PdfDetailBlockDto'],
  ['admin.ts', 'PdfDetailRow', 'PdfDetailRowDto'],
  ['product-catalog.ts', 'CommissionRate', 'CommissionRateDto'],
  ['product-catalog.ts', 'DocumentLink', 'CatalogDocumentUrlDto'],
  // P19.7-T2 (ADR-0221 §1, §5; ADR-0225 §6, §7): the proposal as every route answers it, *Riwayat*'s lines, and step
  // 2's cards — a field renamed on the server would draw an empty panel, a blank line or a card with no name.
  ['proposals.ts', 'Proposal', 'ProposalResponseDto'],
  ['proposals.ts', 'ProposalItem', 'ProposalItemDto'],
  ['proposals.ts', 'ProposalSnapshot', 'ProposalSnapshotDto'],
  ['proposals.ts', 'ProposalFieldView', 'ProposalFieldViewDto'],
  ['proposals.ts', 'ProposalRow', 'ProposalRowDto'],
  ['proposals.ts', 'ProposalPage', 'ProposalPageDto'],
  ['proposals.ts', 'CatalogProduct', 'ProposalCatalogProductDto'],
  // P19.14 (ADR-0254, ADR-0255): the client on the proposal, its details, a pay term, the totals per Cara bayar.
  ['proposals.ts', 'ProposalClient', 'ProposalClientDto'],
  ['proposals.ts', 'ProposalClientDetails', 'ProposalClientDetailsDto'],
  ['proposals.ts', 'ProposalInsured', 'ProposalInsuredDto'],
  ['proposals.ts', 'PayTermView', 'PayTermDto'],
  ['proposals.ts', 'ProposalTotal', 'ProposalTotalDto'],
  ['proposals.ts', 'SnapshotLimits', 'ProposalSnapshotLimitsDto'],
  ['admin.ts', 'ProductPayTerm', 'PayTermDto'],
  ['admin.ts', 'ProductEntryAge', 'EntryAgeDto'],
  ['product-catalog.ts', 'AttackPlan', 'AttackPlanDto'],
  ['product-catalog.ts', 'AttackPlanBrief', 'AttackPlanBriefDto'],
  ['product-catalog.ts', 'AttackPlanAlternative', 'AttackPlanAlternativeDto'],
  // Phase 17: the recruitment plan, the office's pitch slots, and the company's playbook on the console.
  ['recruitment.ts', 'Choice', 'RecruitmentChoiceDto'],
  ['recruitment.ts', 'RecruitmentVocabulary', 'RecruitmentVocabularyDto'],
  ['recruitment.ts', 'RecruitmentBrief', 'RecruitmentBriefDto'],
  ['recruitment.ts', 'RecruitmentProfile', 'RecruitmentProfileDto'],
  ['recruitment.ts', 'RecruitmentOpening', 'RecruitmentOpeningDto'],
  ['recruitment.ts', 'RecruitmentObjection', 'RecruitmentObjectionDto'],
  ['recruitment.ts', 'RecruitmentPlan', 'RecruitmentPlanDto'],
  ['recruitment.ts', 'RecruitmentAttackPlanView', 'RecruitmentAttackPlanDto'],
  ['recruitment-pitch.ts', 'PitchFile', 'PitchFileDto'],
  ['recruitment-pitch.ts', 'PitchChecklistItem', 'PitchChecklistItemDto'],
  ['recruitment-pitch.ts', 'PitchSlot', 'PitchSlotDto'],
  ['recruitment-pitch.ts', 'PitchSummary', 'PitchSummaryDto'],
  ['recruitment-pitch.ts', 'PitchMaterialsView', 'PitchMaterialsDto'],
  ['recruitment-pitch.ts', 'PitchDocumentLink', 'PitchDocumentUrlDto'],
  // P19.4-T5 (ADR-0210): the playbook is read and written as a template section — `CompanyTemplate.playbook` above.
  ['recruitment-playbook.ts', 'PlaybookLimits', 'RecruitmentPlaybookLimitsDto'],
  // In a module of its own since 2026-11-06 (the bundle), which `tenant-config.ts` re-exports.
  ['signed-upload.ts', 'SignedUpload', 'SignedUploadDto'],
  // The Leaderboard's history (UI-300 to UI-304): what every answer carries; the rest extend it, which `declaredFields` cannot follow.
  ['gamification.ts', 'PeriodSpan', 'LeaderboardDto'],
  ['gamification.ts', 'BreakdownLine', 'BreakdownLineDto'],
  // The office game (owner, 24 Dec 2026): *Kantor Agency Saya*. `OfficeTap` extends `OfficeGame`, which `declaredFields` cannot follow.
  ['office-game.ts', 'OfficeGame', 'OfficeGameDto'],
  ['office-game.ts', 'OfficeStage', 'OfficeStageDto'],
  ['office-game.ts', 'OfficeDeco', 'OfficeDecoDto'],
  ['office-game.ts', 'OfficeDrop', 'OfficeDropDto'],
  // Phase 18: the platform's adoption; since P19.19 (ADR-0272) the KPM Overview's second version — the analytics' pairs
  // went with the page. *Red until `backend/openapi.json` is regenerated with the second version's DTOs* (the lead's step).
  ['kpm-overview.ts', 'KpmOverviewView', 'KpmOverviewDto'],
  ['kpm-overview.ts', 'OverviewOffice', 'OfficeHeaderDto'],
  ['kpm-overview.ts', 'OverviewGroupChoice', 'GroupChoiceDto'],
  ['kpm-overview.ts', 'UsageCount', 'UsageCountDto'],
  ['kpm-overview.ts', 'GroupUsage', 'GroupUsageDto'],
  ['kpm-overview.ts', 'OverviewPerson', 'OverviewPersonDto'],
  ['kpm-overview.ts', 'PersonUsage', 'PersonUsageDto'],
  ['kpm-overview.ts', 'PersonCoaching', 'PersonCoachingDto'],
  ['kpm-overview.ts', 'PersonPower', 'PersonPowerDto'],
  ['kpm-overview.ts', 'ChartMonth', 'ChartMonthDto'],
  ['kpm-overview.ts', 'OverviewProduction', 'OverviewProductionDto'],
  ['kpm-overview.ts', 'OverviewSetup', 'SetupDto'],
  ['kpm-overview.ts', 'SetupStepState', 'SetupStepDto'],
  ['kpm-overview.ts', 'OverviewOpenMonth', 'OpenMonthDto'],
  ['kpm-overview.ts', 'SettingsWaiting', 'SettingsWaitingDto'],
  ['kpm-overview.ts', 'SettingsReviewed', 'ReviewedDto'],
  ['kpm-overview.ts', 'OverviewPerformanceView', 'OverviewPerformanceDto'],
  ['kpm-overview.ts', 'PerformanceActual', 'PerformanceActualDto'],
  ['kpm-overview.ts', 'PerformanceRow', 'PerformanceRowDto'],
  ['kpm-overview.ts', 'PerformanceGroup', 'PerformanceGroupDto'],
  // P19.3-T2 (ADR-0200 §2, §3): *Aktif bulan ini* where the month's logging was; the setup card and what waits.
  // P19.3-T3 (UI-152, OD-258): every leader, and the custom groups.
  // Phase 18.1, P19.22-T8 (ADR-0276): the Strategic Leader Forum — the list, a forum's card, its people, its agenda
  // and action items, and a share link. `MeetingView` extends `MeetingCard`, which `declaredFields` cannot follow:
  // its own fields are held in *the forum's routes*, below. Red until `backend/openapi.json` is regenerated.
  ['leader-meetings.ts', 'ForumPerson', 'ForumPersonDto'],
  ['leader-meetings.ts', 'ForumLimits', 'ForumLimitsDto'],
  ['leader-meetings.ts', 'MeetingCard', 'MeetingCardDto'],
  ['leader-meetings.ts', 'MeetingListView', 'MeetingListViewDto'],
  ['leader-meetings.ts', 'AgendaItem', 'AgendaItemDto'],
  ['leader-meetings.ts', 'ActionItem', 'LeaderActionItemDto'],
  ['leader-meetings.ts', 'ShareLink', 'ShareLinkDto'],
  // Phase 18.2 (P18.2-T5, T6): KPM Events — the list and the modal read every one of these off `GET /events`
  // and the writes' answers; *View feedback* reads the roll call and the Feedback Summary; the picker its people.
  ['events.ts', 'GuestEventList', 'GuestEventListDto'],
  ['events.ts', 'GuestEvent', 'GuestEventDto'],
  ['events.ts', 'GuestEventType', 'GuestEventTypeDto'],
  ['events.ts', 'GuestEventAudience', 'GuestEventAudienceDto'],
  ['events.ts', 'GuestEventMe', 'MyEventPartDto'],
  ['events.ts', 'GuestFeedback', 'MyEventFeedbackDto'],
  ['events.ts', 'GuestEventLimits', 'GuestEventLimitsDto'],
  ['events.ts', 'GuestEventCan', 'GuestEventCanDto'],
  ['events.ts', 'NpsConstants', 'NpsConstantsDto'],
  // P19.25-T1, T2 (ADR-0281): Advanced analytics › Event.
  ['event-analytics.ts', 'Kehadiran', 'KehadiranDto'],
  ['event-analytics.ts', 'KehadiranFigure', 'KehadiranFigureDto'],
  ['event-analytics.ts', 'PastEventRow', 'PastEventRowDto'],
  ['event-analytics.ts', 'UpcomingEventRow', 'UpcomingEventRowDto'],
  ['event-analytics.ts', 'KehadiranPerson', 'KehadiranPersonDto'],
  ['event-analytics.ts', 'KehadiranGroupCard', 'KehadiranGroupCardDto'],
  ['event-analytics.ts', 'KehadiranAbGroup', 'KehadiranAbGroupDto'],
  ['event-analytics.ts', 'EventFeedback', 'EventFeedbackDto'],
  ['event-analytics.ts', 'FeedbackEventRow', 'FeedbackEventRowDto'],
  ['events-admin.ts', 'RollCall', 'RollCallDto'],
  ['events-admin.ts', 'RollCallRow', 'RollCallRowDto'],
  ['events-admin.ts', 'RollCallCan', 'RollCallCanDto'],
  ['events-admin.ts', 'FeedbackSummary', 'FeedbackSummaryDto'],
  ['events-admin.ts', 'FeedbackRow', 'FeedbackRowDto'],
  ['events-admin.ts', 'EventInvitee', 'EventInviteeDto'],
  ['events-admin.ts', 'EventInviteeList', 'EventInviteeListDto'],
];

describe('the frontend types match the API document (P3.1-T11 AC-4)', () => {
  it('reads a document with something in it', () => {
    expect(Object.keys(doc.components.schemas).length).toBeGreaterThan(30);
  });

  it.each(PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    const extra = declaredFields(file, ours).filter((f) => !documented.has(f));
    // Anything listed here is a field a screen reads and the API never sends.
    expect(extra).toEqual([]);
  });

  it('P13.1-T4 AC-1: a lead carries no lawful basis, in or out (ADR-0108 §1)', () => {
    // The screen sends none and reads none; the document must not offer one to anybody else either.
    expect(propertiesOf('LeadResponseDto')).not.toContain('lawfulBasis');
    expect(propertiesOf('LeadResponseDto')).not.toContain('consentAt');
    expect(propertiesOf('CreateLeadDto')).not.toContain('lawfulBasis');
    expect(propertiesOf('UpdateLeadDto')).not.toContain('lawfulBasis');
    expect(declaredFields('leads.ts', 'Lead')).not.toContain('lawfulBasis');
  });

  it('Phase 14: the description’s bound on screen is the one the API validates (OD-136)', () => {
    expect(doc.components.schemas.SaveProductOverridesDto.properties?.description.maxLength)
      .toBe(PRODUCT_DESCRIPTION_MAX);
  });

  it('Phase 17: a PDF the screens refuse as too large is the one the API refuses (ASSET_MAX_BYTES)', () => {
    expect(doc.components.schemas.RequestDocumentUploadDto.properties?.bytes.maximum).toBe(PDF_MAX_BYTES);
  });

  it('P19.6-T2 AC-1 a training file the screens accept is one the API accepts, an HTML lesson among them (ADR-0217 §1)', () => {
    const accepted = (doc.components.schemas.RequestUploadDto.properties?.mimeType as { enum?: string[] } | undefined)?.enum;
    expect([...(accepted ?? [])].sort()).toEqual([...TRAINING_ALLOWED].sort());
    expect(accepted).toContain('text/html');
  });

  it('P14 exit review: the commission editor stops adding years where the API stops taking them (ADR-0119)', () => {
    expect(doc.components.schemas.CommissionYearDto.properties?.year.maximum).toBe(COMMISSION_MAX_YEARS);
  });

  it('P19.4-T4 AC-1 the objection cards stop where the API stops taking them (PRODUCT_OBJECTIONS_MAX)', () => {
    expect(doc.components.schemas.DefaultAttackPlanDto.properties?.objections.maxItems).toBe(OBJECTIONS_MAX);
    expect(doc.components.schemas.SaveProductOverridesDto.properties?.objections.maxItems).toBe(OBJECTIONS_MAX);
  });

  it('P19.14-T1 AC-3 the age stepper stops where the API stops taking a client’s age (LEAD_AGE, 1 to 100)', () => {
    for (const dto of ['ProposalClientInputDto', 'ProposalClientDto', 'ProposalInsuredDto']) {
      expect(doc.components.schemas[dto].properties?.age).toMatchObject({ minimum: LEAD_AGE_MIN, maximum: LEAD_AGE_MAX });
    }
  });

  it('P19.14-T1 AC-4 a lead carries no age and no gender: neither taken nor answered, and no birth date ever', () => {
    for (const dto of ['CreateLeadDto', 'UpdateLeadDto', 'LeadResponseDto']) {
      for (const key of ['age', 'ageRecordedOn', 'gender', 'birthDate']) expect(propertiesOf(dto)).not.toContain(key);
    }
    expect(propertiesOf('ProposalClientDetailsInputDto')).not.toContain('birthDate');
    expect(propertiesOf('LeadProposalsDto')).toEqual(expect.arrayContaining(['client', 'latest']));
  });

  it('P19.14-T2 AC-1 no channel and no proposal-wide cara bayar: each item carries its own', () => {
    expect(propertiesOf('ProposalResponseDto')).not.toEqual(expect.arrayContaining(['channel']));
    expect(propertiesOf('ProposalResponseDto')).not.toContain('payFrequency');
    expect(propertiesOf('UpdateProposalDto')).not.toContain('channel');
    expect(propertiesOf('ProposalItemDto')).toEqual(expect.arrayContaining(['payFrequency', 'payTerm', 'smoker', 'up', 'fixedField']));
    expect((doc.paths['/api/v1/proposals/catalog'].get.parameters ?? []).map((p) => p.name)).toEqual(['age']);
  });

  it('P19.7-T1 AC-3 the Proposal editor stops at the API’s counts (PROPOSAL, §B.34)', () => {
    const product = doc.components.schemas.UpdateProductDto.properties!;
    expect(product.proposalFields.maxItems).toBe(PROPOSAL_LIMITS.FIELDS);
    expect(product.planOptions.maxItems).toBe(PROPOSAL_LIMITS.PLAN_OPTIONS);
    expect(product.faq.maxItems).toBe(PROPOSAL_LIMITS.FAQ);
    const field = doc.components.schemas.ProposalFieldDto.properties!;
    expect(field.options.maxItems).toBe(PROPOSAL_LIMITS.CHIP_OPTIONS);
    expect(field.quickAmounts.maxItems).toBe(PROPOSAL_LIMITS.QUICK_AMOUNTS);
    expect(doc.components.schemas.PlanOptionDto.properties!.highlights.maxItems).toBe(PROPOSAL_LIMITS.PLAN_HIGHLIGHTS);
    expect(doc.components.schemas.PdfDetailBlockDto.properties!.rows.maxItems).toBe(PROPOSAL_LIMITS.DETAIL_ROWS);
    expect(doc.components.schemas.SaveProductOverridesDto.properties!.faq.maxItems).toBe(PROPOSAL_LIMITS.FAQ);
    expect(propertiesOf('KpmProductDto')).toEqual(expect.arrayContaining(['faq', 'plans']));
  });

  it('P19.7-T2 AC-6 step 2 stops adding products where the API stops taking them (PROPOSAL.ITEMS_MAX, §B.34)', () => {
    expect(doc.components.schemas.ProposalResponseDto.properties?.items.maxItems).toBe(PROPOSAL_ITEMS_MAX);
  });

  it('P19.4-T4 AC-9, AC-12 the product the Super Admin edits carries its kind, its bases and its currencies', () => {
    expect(propertiesOf('ProductResponseDto')).toEqual(expect.arrayContaining(['kind', 'attachesTo', 'currencies']));
    expect(doc.components.schemas.ProductResponseDto.properties?.currencies.items?.enum).toEqual([...PRODUCT_CURRENCIES]);
    expect(propertiesOf('KpmProductDto')).toEqual(expect.arrayContaining(['kind', 'attachesTo']));
  });

  it('P18.8-T3 AC-1 + Add agent’s Name stops where the API stops taking it', () => {
    expect(doc.components.schemas.AddAgentDto.properties?.fullName.maxLength).toBe(INVITE_NAME_MAX);
  });

  it('P11 exit review: the input limits a screen repeats are the ones the API validates', () => {
    const coachingParts = readFileSync(join(__dirname, '..', 'components', 'coaching-reopen-dialog.tsx'), 'utf8'); // P18.11-T16: `ReopenDialog`'s own module
    const reasonMax = Number(/const REASON_MAX = (\d+);/.exec(coachingParts)?.[1]);
    expect(doc.components.schemas.SaveLeaderNoteDto.properties?.text.maxLength).toBe(LEADER_NOTE_MAX);
    expect(doc.components.schemas.ReopenCoachingSessionDto.properties?.reason.maxLength).toBe(reasonMax);
  });

  it('every path the client calls exists in the document', () => {
    const paths = new Set(Object.keys(doc.paths).map((p) => p.replace('/api/v1', '')));
    const sources = [
      'admin.ts', 'org.ts', 'join.ts', 'notifications.ts', 'session.ts', 'api.ts', 'coaching.ts', 'leader-limit-requests.ts',
    ];
    const called = new Set<string>();
    for (const file of sources) {
      for (const path of callsIn(readFileSync(join(__dirname, file), 'utf8'))) called.add(path);
    }
    expect(called.size).toBeGreaterThan(20);

    const unknown = [...called].filter((p) => !matches(p, paths));
    expect(unknown).toEqual([]);
  });
});


/**
 * **P18.10-T1 AC-1: the two languages and the default are the backend's** (ADR-0179 §1, invariant §7). Read out of
 * its constants module, as `format.spec.ts` reads the office's timezone, because no route documents them yet:
 * P18.10-T2's `GET /auth/me` answers `user.locale`, and from then the document's values for it are held here as well.
 */
describe('the languages are the backend’s (P18.10-T1 AC-1)', () => {
  const backend = readFileSync(
    join(__dirname, '..', '..', '..', 'backend', 'src', 'domain', 'constants', 'language.ts'), 'utf8',
  );

  it('LANGUAGES is the backend’s list, in its order', () => {
    const declared = /export const LANGUAGES = \[([^\]]*)\] as const;/.exec(backend);
    expect(declared).not.toBeNull();
    expect([...declared![1].matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...LANGUAGES]);
  });

  it('DEFAULT_LANGUAGE is the backend’s: Bahasa Indonesia', () => {
    expect(/export const DEFAULT_LANGUAGE: Language = '([^']+)';/.exec(backend)?.[1]).toBe(DEFAULT_LANGUAGE);
  });

  /*
   * **The two flip together** (ADR-0179's dated note of 2026-10-29). The backend's `language.spec.ts` reads this half
   * only where the frontend repository is cloned beside it, which the backend's own CI does not; this suite always has
   * the backend beside it, so here is where a flip in one repository and not the other fails.
   */
  it('P18.10-T5 AC-1 LANGUAGE_LIVE is the backend’s: both live, or neither', () => {
    const declared = /export const LANGUAGE_LIVE: boolean = (true|false);/.exec(backend);
    expect(declared).not.toBeNull();
    expect(declared![1]).toBe(String(LANGUAGE_LIVE));
  });
});

/**
 * **P18.10-T2 AC-1: the account's language, as the document holds it** — from here the two languages are a route's
 * values as well as a module's, and held to both (invariant §7).
 */
describe('the account’s language matches the API document (P18.10-T2 AC-1)', () => {
  const user = doc.components.schemas.MeUserDto;

  it('GET /auth/me answers user.locale — one of the two, never null — and localeChosen, always', () => {
    expect(user.properties?.locale?.enum).toEqual([...LANGUAGES]);
    expect(user.properties?.locale?.nullable).toBeFalsy();
    expect(user.properties?.localeChosen?.type).toBe('boolean');
    expect(user.required).toEqual(expect.arrayContaining(['locale', 'localeChosen']));
  });

  it('Me.user declares both as the document names them', () => {
    const session = readFileSync(join(__dirname, 'session.ts'), 'utf8');
    expect(session).toMatch(/^\s{4}locale\?: Language;$/m);
    expect(session).toMatch(/^\s{4}localeChosen\?: boolean;$/m);
  });

  it('PATCH /auth/me takes locale, one of the two', () => {
    expect(doc.components.schemas.UpdateProfileDto.properties?.locale?.enum).toEqual([...LANGUAGES]);
  });

  it('the switch and Your account save through a path the document has', () => {
    const paths = new Set(Object.keys(doc.paths).map((p) => p.replace('/api/v1', '')));
    const called = callsIn(readFileSync(join(__dirname, '..', 'i18n', 'choose-language.ts'), 'utf8'));
    expect(called).toEqual(['/auth/me']);
    expect(called.filter((p) => !matches(p, paths))).toEqual([]);
    expect(doc.paths['/api/v1/auth/me'].patch).toBeDefined();
  });
});

/**
 * P12.1: the inbox's shapes, held to their **shape** as the calendar's are (below): a field we read as
 * always there is one the document requires, and one it marks `nullable` we type with `| null` — a
 * row's `readAt` is the difference between *Mark as read* and *Mark as unread*.
 */
const INBOX_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['notifications.ts', 'InboxItem', 'InboxItemDto'],
  ['notifications.ts', 'InboxPage', 'InboxDto'],
  ['notifications.ts', 'ReadState', 'NotificationReadStateDto'],
  ['notifications.ts', 'ReadAllState', 'UnreadCountDto'],
];

describe('the inbox’s types match the API document (P12.1-T4)', () => {
  it.each(INBOX_PAIRS)('%s › %s is shaped as %s promises: required and nullable', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
    }
    expect(problems).toEqual([]);
  });

  it('pages by the two queries the API documents, the page at the API’s default, and neither list asks for more than it serves', () => {
    const query = (doc.paths['/api/v1/notifications'].get.parameters ?? []).filter((p) => p.in === 'query');
    expect(query.map((p) => p.name).sort()).toEqual(['page', 'pageSize']);
    const pageSize = query.find((p) => p.name === 'pageSize')?.schema;
    const max = pageSize?.maximum ?? 0;
    // `/notifications` shows the API's own default (the backend's `INBOX_PAGE.DEFAULT_SIZE`), pinned
    // here so the two cannot drift (invariant §7).
    expect(INBOX_PAGE_SIZE).toBe(pageSize?.default);
    expect(INBOX_PAGE_SIZE).toBeLessThanOrEqual(max);
    expect(POPOVER_PAGE_SIZE).toBeLessThanOrEqual(max);
  });

  it('every write the rows make is a route in the document', () => {
    for (const path of ['/notifications/{notificationId}/read', '/notifications/{notificationId}/unread', '/notifications/read-all']) {
      expect(doc.paths[`/api/v1${path}`]?.post, path).toBeDefined();
    }
  });
});

/**
 * P12: the calendar's shapes. Held until the document had the calendar's routes, and **enforced
 * unconditionally now that it has**: a hold keyed on a route would skip the whole block, quietly, the
 * day that route was renamed.
 *
 * Beyond the names, the calendar's pairs are held to the field's **shape**, in the same direction —
 * nothing a screen relies on that the API does not promise:
 *
 * - a field we declare without `?` is one the document **requires**: a screen reads it as always there;
 * - a field the document marks `nullable` is one we type with `| null`: `null` is not a `string`, and
 *   a screen that trims it throws;
 * - a field the document lists values for is typed with **exactly** those values: one the API sends
 *   that we lack has no word on screen, and one we keep that it never sends is a branch nobody walks.
 */
const CALENDAR_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['calendar.ts', 'CalendarRead', 'CalendarPeriodDto'],
  ['calendar.ts', 'CalendarDay', 'CalendarDayDto'],
  ['calendar.ts', 'CalendarNow', 'CalendarNowDto'],
  ['calendar.ts', 'CalendarSubject', 'CalendarSubjectDto'],
  ['calendar.ts', 'CalendarRung', 'CalendarRungDto'],
  ['calendar.ts', 'CalendarPerson', 'CalendarPersonDto'],
  ['calendar.ts', 'CalendarInvitee', 'CalendarInviteeDto'],
  ['calendar.ts', 'CalendarEntry', 'CalendarEntryDto'],
  ['calendar.ts', 'CalendarBusy', 'CalendarBusyBlockDto'],
  ['calendar.ts', 'CalendarEntryDeleted', 'CalendarDeletedDto'],
  ['calendar.ts', 'CalendarPeopleItem', 'CalendarPersonRowDto'],
  ['calendar.ts', 'CalendarPeoplePageInfo', 'CalendarPageDto'],
  ['calendar.ts', 'CalendarPeoplePage', 'CalendarPeoplePageDto'],
  ['calendar.ts', 'CalendarDownlinePerson', 'CalendarDownlineRowDto'],
  ['calendar.ts', 'CalendarDownline', 'CalendarDownlineDto'],
  // P13.1-T8: *Hide my personal activities* (ADR-0110), read and sent whole.
  // In a module of its own since 2026-11-06 (the bundle), which `calendar.ts` re-exports.
  ['calendar-settings.ts', 'CalendarSettings', 'CalendarSettingsDto'],
  ['calendar-settings.ts', 'CalendarSettings', 'SaveCalendarSettingsDto'],
  // UI V1 (UI-104): what other features put on the calendar — its Tugas and the events joined.
  ['calendar.ts', 'CalendarTask', 'CalendarTaskDto'],
  ['calendar.ts', 'CalendarTaskLead', 'CalendarTaskLeadDto'],
  ['calendar.ts', 'CalendarTaskCoaching', 'CalendarTaskCoachingDto'],
  ['calendar.ts', 'CalendarHiddenTask', 'CalendarHiddenTaskDto'],
  ['calendar.ts', 'CalendarJoinedEvent', 'CalendarJoinedEventDto'],
  ['calendar.ts', 'CalendarEventType', 'CalendarEventTypeDto'],
];

/** The three writes that send an `EntryInput`, and what each call adds to it (`calendar.ts`). */
const CALENDAR_WRITES: ReadonlyArray<[dto: string, added: string[]]> = [
  ['CreateCalendarEntryDto', []],
  ['UpdateCalendarEntryDto', ['version']],
  ['CreateCalendarBlockDto', ['membershipId']],
];

describe('the calendar’s types match the API document (P12)', () => {
  it('reads a document that has the calendar in it', () => {
    expect(Object.keys(doc.paths)).toContain('/api/v1/calendar/entries');
  });

  it.each(CALENDAR_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(CALENDAR_PAIRS)('%s › %s is shaped as %s promises: required, nullable, its values', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      if (theirValues.length > 0) {
        const ourValues = literalsOf(file, field.type);
        if (ourValues === null) problems.push(`${field.name}: documented as values, declared as ${field.type}`);
        else if ([...ourValues].sort().join() !== [...theirValues].sort().join()) {
          problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it.each(CALENDAR_WRITES)('a save sends only what %s takes, and everything it requires', (dto, added) => {
    const documented = new Set(propertiesOf(dto));
    const sent = [...declaredFields('calendar.ts', 'EntryInput'), ...added];
    expect(sent.filter((f) => !documented.has(f))).toEqual([]);
    const always = new Set([...declaredTypes('calendar.ts', 'EntryInput').filter((f) => !f.optional).map((f) => f.name), ...added]);
    expect((doc.components.schemas[dto].required ?? []).filter((f) => !always.has(f))).toEqual([]);
  });

  it('an answer sends one of the two answers the API takes', () => {
    expect(doc.components.schemas.AnswerCalendarEntryDto.required).toEqual(['answer']);
    const answer = (literalsOf('calendar.ts', 'Answer') ?? []).filter((a) => a !== 'pending');
    expect([...answer].sort()).toEqual([...(doc.components.schemas.AnswerCalendarEntryDto.properties?.answer.enum ?? [])].sort());
  });

  it.each(CALENDAR_WRITES)('P12-T2 AC-5: the limits the entry dialog repeats are the ones %s validates', (dto) => {
    const fields = doc.components.schemas[dto].properties ?? {};
    expect(fields.title.maxLength).toBe(TITLE_MAX);
    expect(fields.notes.maxLength).toBe(NOTES_MAX);
    expect(fields.inviteeIds.maxItems).toBe(INVITEES_MAX);
  });

  /*
   * A trip's length is a rule between two fields, so no `maximum` carries it: the document says it in
   * `endsOn`'s description, written from the backend's own constant, and that sentence is read here.
   */
  it.each(CALENDAR_WRITES)('m3: TRIP_DAYS_MAX is the trip limit %s documents on endsOn', (dto) => {
    const description = doc.components.schemas[dto].properties?.endsOn?.description ?? '';
    const limit = /at most (\d+) days/.exec(description);
    expect(limit, description).not.toBeNull();
    expect(Number(limit![1])).toBe(TRIP_DAYS_MAX);
  });

  it('P13.1-T9: the Dashboard names its subject as the API does — `for`, never `membershipId`', () => {
    const params = (doc.paths['/api/v1/activity/dashboard'].get.parameters ?? []).filter((p) => p.in === 'query');
    expect(params.map((p) => p.name).sort()).toEqual(['for', 'from', 'range', 'to']);
    expect(params.find((p) => p.name === 'for')?.schema?.maxLength).toBe(64);
  });

  it('every query a calendar call sends is one the API documents, and the picker asks for no more than it serves', () => {
    const params = (path: string, verb: string) =>
      (doc.paths[`/api/v1${path}`][verb].parameters ?? []).filter((p) => p.in === 'query');
    expect(params('/calendar/entries', 'get').map((p) => p.name).sort()).toEqual(['date', 'for', 'view']);
    expect(params('/calendar/people', 'get').map((p) => p.name).sort()).toEqual(['cursor', 'limit', 'q']);
    expect(params('/calendar/entries/{entryId}', 'delete').map((p) => p.name)).toEqual(['version']);
    expect(params('/calendar/people', 'get').find((p) => p.name === 'limit')?.schema?.maximum).toBe(PEOPLE_PAGE);
  });

  it('every path the calendar calls exists in the document', () => {
    const paths = new Set(Object.keys(doc.paths).map((p) => p.replace('/api/v1', '')));
    const called = callsIn(readFileSync(join(__dirname, 'calendar.ts'), 'utf8'));
    expect(called.length).toBeGreaterThanOrEqual(8);
    expect(called.filter((p) => !matches(p, paths))).toEqual([]);
  });
});

/** Each field of one of our interfaces with how it is declared: `?`, `| null`, and its type's text. */
function declaredTypes(file: string, name: string): { name: string; optional: boolean; nullable: boolean; type: string }[] {
  const src = readFileSync(join(__dirname, file), 'utf8');
  const body = new RegExp(`export interface ${name} \\{([^}]*)\\}`, 's').exec(src);
  if (!body) throw new Error(`no interface ${name} in ${file}`);
  return [...body[1].matchAll(/^\s{2}(\w+)(\?)?:\s*([^;]+);/gm)].map((m) => {
    const parts = m[3].split('|').map((t) => t.trim());
    return {
      name: m[1],
      optional: m[2] === '?',
      nullable: parts.includes('null'),
      type: parts.filter((t) => t !== 'null').join(' | '),
    };
  });
}

/**
 * The string values a declared type allows: its own literals, or those of the `export type` alias it
 * names in the same file. `null` for anything else — `string`, a generic — which no list can check.
 */
function literalsOf(file: string, type: string): string[] | null {
  const literals = (text: string) => {
    const parts = text.split('|').map((t) => t.trim());
    return parts.every((t) => /^'[^']*'$/.test(t)) ? parts.map((t) => t.slice(1, -1)) : null;
  };
  const own = literals(type);
  if (own) return own;
  if (!/^\w+$/.test(type)) return null;
  const src = readFileSync(join(__dirname, file), 'utf8');
  const alias = new RegExp(`export type ${type} = ([^;]+);`).exec(src);
  return alias ? literals(alias[1]) : null;
}

/**
 * Every path passed to `api(...)`, with each interpolation reduced to `*`.
 *
 * A scanner rather than a regex, because the calls nest: `/members${query ? `?${query}`
 * : ''}` has a template literal **inside** its interpolation, and a regex that stops at
 * the next backtick reads the path as `/members${query ` — which then fails to match
 * anything and reports a route that is perfectly fine.
 */
function callsIn(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/\bapi(?:<[^>]*>)?\(\s*[`']/g)) {
    const quote = src[m.index! + m[0].length - 1];
    let i = m.index! + m[0].length;
    let path = '';
    let depth = 0;
    while (i < src.length) {
      const ch = src[i];
      if (depth === 0 && ch === quote) break;
      if (depth === 0 && ch === '$' && src[i + 1] === '{') {
        path += '*';
        depth = 1;
        i += 2;
        continue;
      }
      if (depth > 0) {
        if (ch === '{') depth += 1;
        if (ch === '}') depth -= 1;
        i += 1;
        continue;
      }
      path += ch;
      i += 1;
    }
    // A query string is not part of the path. An interpolation that is not preceded by
    // `/` is not a segment either — `/members${query ? '?…' : ''}` appends a query, while
    // `/members/${id}` names a parameter.
    out.push(path.split('?')[0].replace(/([^/])\*$/, '$1'));
  }
  return out;
}

/** A called path matches a documented one when their segments line up, `*` against `{…}`. */
function matches(called: string, documented: Set<string>): boolean {
  const want = called.split('/');
  for (const path of documented) {
    const have = path.split('/');
    if (have.length !== want.length) continue;
    if (have.every((seg, i) => seg === want[i] || (seg.startsWith('{') && want[i] === '*'))) return true;
  }
  return false;
}

/**
 * P13: the activation's shapes, held to their shape as the calendar's are: a field read as always there
 * is one the document requires, one it marks `nullable` is typed `| null`, and a field it lists values
 * for is typed with exactly those values.
 */
const ACTIVATION_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['activation.ts', 'ActivationView', 'ActivationViewDto'],
  ['activation.ts', 'ActivationAspectProgress', 'ActivationAspectProgressDto'],
  ['activation.ts', 'ActivationItemProgress', 'ActivationItemProgressDto'],
  ['activation.ts', 'ActivationItemLink', 'ActivationLinkDto'],
  ['activation.ts', 'ActivationPerson', 'ActivationPersonDto'],
  ['activation.ts', 'ActivationCorrection', 'ActivationStartCorrectedDto'],
  ['activation.ts', 'ActivationNote', 'ActivationNoteDto'],
  ['activation.ts', 'ActivationNoteSaved', 'ActivationNoteSavedDto'],
  // P18.8-T4: the source line's record and the closings *Which case?* offers.
  ['activation.ts', 'ActivationItemRecord', 'ActivationItemRecordDto'],
  ['activation.ts', 'ActivationClosing', 'ActivationClosingDto'],
  ['activation.ts', 'ActivationClosings', 'ActivationClosingsDto'],
  ['activation.ts', 'NewHiresRoster', 'NewHiresRosterDto'],
  // P18.8-T6: the year of new hires by their 3M result and its figures (*Mark left* retired with UI-025).
  ['activation.ts', 'NewHireRow', 'NewHireRowDto'],
  // P19.11-T2 AC-4 (UX-14): the row's person carries their photo, for the circle of a hire not activated yet.
  ['activation.ts', 'NewHirePerson', 'NewHirePersonDto'],
  ['activation.ts', 'NewHireUnitRef', 'NewHireUnitRefDto'],
  ['activation.ts', 'NewHireUnit', 'NewHireUnitDto'],
  ['activation.ts', 'NewHireChecklist', 'NewHireChecklistDto'],
  ['activation.ts', 'NewHiresSections', 'NewHiresSectionsDto'],
  ['activation.ts', 'NewHiresWindow', 'NewHiresWindowDto'],
  ['activation.ts', 'Activation3MShare', 'Activation3MShareDto'],
  ['activation.ts', 'Activation3MMonth', 'Activation3MMonthDto'],
  ['activation.ts', 'Activation3MFigures', 'Activation3MFiguresDto'],
  // UI V1 (UI-023, UI-027): the detail's strip, and the leader and number in its header.
  ['activation.ts', 'NewHireStanding', 'NewHireStandingDto'],
  ['activation.ts', 'NewHireLeader', 'NewHireLeaderDto'],
  // P19.9-T3 AC-5: an activation served empty past the first year, or for a listed new hire with none.
  ['activation.ts', 'ActivationEmpty', 'ActivationEmptyDto'],
  ['session.ts', 'MeActivation', 'MeActivationDto'],
];

describe('the activation’s types match the API document (P13)', () => {
  it.each(ACTIVATION_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(ACTIVATION_PAIRS)('%s › %s is shaped as %s promises: required, nullable, its values', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      if (theirValues.length > 0) {
        const ourValues = literalsOf(file, field.type);
        if (ourValues === null) problems.push(`${field.name}: documented as values, declared as ${field.type}`);
        else if ([...ourValues].sort().join() !== [...theirValues].sort().join()) {
          problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('the hire’s tick sends only what TickOwnActivationItemDto takes, and a leader’s only `done`', () => {
    const own = new Set(propertiesOf('TickOwnActivationItemDto'));
    expect(declaredFields('activation.ts', 'MyItemInput').filter((f) => !own.has(f))).toEqual([]);
    // P18.8-T4 AC-3: a leader's tick of a data-backed item carries its record.
    expect(propertiesOf('TickHireActivationItemDto')).toEqual(['done', 'record']);
    expect(declaredFields('activation.ts', 'ActivationRecordInput').filter((f) => !new Set(propertiesOf('ActivationItemRecordInputDto')).has(f)))
      .toEqual([]);
  });

  it('the limits the screens repeat are the ones the API validates (invariant §7)', () => {
    expect(doc.components.schemas.TickOwnActivationItemDto.properties?.note.maxLength).toBe(ITEM_NOTE_MAX);
    expect(doc.components.schemas.SaveActivationNoteDto.properties?.text.maxLength).toBe(ACTIVATION_NOTE_MAX);
    const description = doc.components.schemas.CorrectActivationStartDto.properties?.startDate?.description ?? '';
    expect(Number(/at most (\d+) days/.exec(description)?.[1])).toBe(START_DATE_BACK_DAYS);
  });

  it('every path the activation calls exists in the document', () => {
    const paths = new Set(Object.keys(doc.paths).map((p) => p.replace('/api/v1', '')));
    const called = callsIn(readFileSync(join(__dirname, 'activation.ts'), 'utf8'));
    // P18.8-T4: the two closings reads. UI-025: *Mark left* retired, its call with it.
    expect(called.length).toBe(10);
    expect(called.filter((p) => !matches(p, paths))).toEqual([]);
  });
});

/**
 * P18.2-T1 to T4: training's shapes, held to their shape as the activation's are — the learner's list and
 * module page, and the coaching *Training* tab, read these fields straight off the response.
 */
const TRAINING_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['training.ts', 'TrainingProgressView', 'TrainingProgressDto'],
  ['training.ts', 'TrainingCategoryProgress', 'TrainingCategoryProgressDto'],
  ['training.ts', 'TrainingSkillProgress', 'TrainingSkillProgressDto'],
  ['training.ts', 'TrainingModuleRow', 'TrainingModuleRowDto'],
  ['training.ts', 'TrainingArchivedModuleRow', 'TrainingArchivedModuleDto'],
  ['training.ts', 'TrainingModulePage', 'TrainingModulePageDto'],
  ['training.ts', 'TrainingRef', 'TrainingPlaceDto'],
  ['training.ts', 'TrainingModuleCan', 'TrainingModuleCanDto'],
  ['training.ts', 'TrainingItemView', 'TrainingItemDto'],
  ['training.ts', 'TrainingOpenAnswer', 'TrainingOpenDto'],
];

describe('training’s types match the API document (P18.2-T1 to T4)', () => {
  it.each(TRAINING_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(TRAINING_PAIRS)('%s › %s is shaped as %s promises: required, nullable, its values', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      if (theirValues.length > 0) {
        const ourValues = literalsOf(file, field.type);
        if (ourValues === null) problems.push(`${field.name}: documented as values, declared as ${field.type}`);
        else if ([...ourValues].sort().join() !== [...theirValues].sort().join()) {
          problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('the status write sends only what SetTrainingStatusDto takes, with its values', () => {
    expect(propertiesOf('SetTrainingStatusDto')).toEqual(['status']);
    const values = (doc.components.schemas.SetTrainingStatusDto.properties?.status.enum ?? []) as string[];
    expect([...values].sort()).toEqual([...(literalsOf('training.ts', 'TrainingStatus') ?? [])].sort());
  });

  it('every route the training client calls is in the document, with its method', async () => {
    const { vi } = await import('vitest');
    const training = await import('./training');
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push(`${(init.method ?? 'GET').toLowerCase()} ${new URL(url).pathname.replace('/api/v1', '')}`);
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }));
    try {
      await training.readTrainingProgress();
      await training.readCoacheeTraining('m1');
      await training.readTrainingModule('MOD');
      await training.openTrainingItem('MOD', 'it1');
      await training.setTrainingStatus('MOD', 'done');
    } finally {
      vi.unstubAllGlobals();
    }

    expect(sent).toHaveLength(5);
    const routes = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => ({ method, path: path.replace('/api/v1', '') })));
    const unknown = sent.filter((call) => {
      const [method, path] = call.split(' ');
      const asCalled = path.split('/').map((seg) => (['m1', 'MOD', 'it1'].includes(seg) ? '*' : seg)).join('/');
      return !routes.some((r) => r.method === method && matches(asCalled, new Set([r.path])));
    });
    expect(unknown).toEqual([]);
  });
});

/**
 * P18.2-T7 to T9: campaigns' shapes — the list, the dialog and its progress, the chases on the Summary and the
 * coachee's card, the Unit Dashboard's *Chasing MDRT* and chips, the Owner's form's fields and the registry's
 * `campaign` flag — held to their shape as training's are. `CampaignDetail` extends `CampaignCard`, which
 * `declaredFields` cannot follow: its own fields are held in the last test.
 */
const CAMPAIGN_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['campaigns.ts', 'CampaignPoster', 'AgentCampaignPosterDto'],
  ['campaigns.ts', 'CampaignRequirement', 'AgentCampaignRequirementDto'],
  ['campaigns.ts', 'CampaignCard', 'CampaignCardDto'],
  ['campaigns.ts', 'CampaignCan', 'CampaignCanDto'],
  ['campaigns.ts', 'CampaignList', 'CampaignListDto'],
  ['campaigns.ts', 'ProgressRow', 'CampaignProgressRowDto'],
  ['campaigns.ts', 'CampaignProgress', 'CampaignProgressDto'],
  ['campaigns.ts', 'ChasedCampaign', 'ChasedCampaignDto'],
  ['campaigns.ts', 'ChasingList', 'ChasingDto'],
  ['tenant-config.ts', 'CampaignRow', 'CampaignDto'],
  ['tenant-config.ts', 'CampaignRowPoster', 'CampaignPosterDto'],
  ['tenant-config.ts', 'MetricDefinition', 'MetricDefinitionDto'],
  ['unit-dashboard.ts', 'ChasedRef', 'UnitChasedCampaignDto'],
  ['unit-dashboard.ts', 'MdrtHeader', 'UnitMdrtDto'],
  // P19.18-T1 (ADR-0271 §3, §5): the panel's two navy tiles and their sheets, and a row's coaching tile and leads.
  ['unit-dashboard.ts', 'ActiveAgentTile', 'UnitActiveAgentTileDto'],
  ['unit-dashboard.ts', 'UnitActiveAgent', 'UnitActiveAgentDto'],
  ['unit-dashboard.ts', 'UnitActiveAgentUnit', 'UnitActiveAgentUnitDto'],
  ['unit-dashboard.ts', 'RecruitmentTile', 'UnitRecruitmentTileDto'],
  ['unit-dashboard.ts', 'UnitRecruit', 'UnitRecruitDto'],
  ['unit-dashboard.ts', 'UnitCoachingStatus', 'UnitCoachingStatusDto'],
  ['unit-dashboard.ts', 'UnitLeadsByType', 'UnitLeadsByTypeDto'],
];

describe('campaigns’ types match the API document (P18.2-T7 to T9)', () => {
  it.each(CAMPAIGN_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(CAMPAIGN_PAIRS)('%s › %s is shaped as %s promises: required, nullable, and the values it names', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      // Where we name the values (a kind, a phase, a state, a palette), they are the document's; a unit or a
      // comparator we read as text is printed, not branched on.
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      const ourValues = literalsOf(file, field.type);
      if (theirValues.length > 0 && ourValues !== null && [...ourValues].sort().join() !== [...theirValues].sort().join()) {
        problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the Unit Dashboard’s row and view carry the chases and the MDRT header', () => {
    expect(propertiesOf('UnitRowDto')).toEqual(expect.arrayContaining(['chasingMdrt', 'campaigns']));
    expect(propertiesOf('UnitDashboardDto')).toContain('mdrt');
  });

  it('P18.8-T5 the Unit Dashboard’s row, totals and team carry who counts for production (ADR-0172)', () => {
    // `UnitRow`'s body holds a `}` in a comment before its end, so only the document's side is read for it.
    expect(propertiesOf('UnitRowDto')).toContain('newHireBeforeFirstSale');
    expect(propertiesOf('UnitTotalDto')).toContain('newHires');
    expect(declaredFields('unit-dashboard.ts', 'UnitTotal')).toContain('newHires');
    expect(propertiesOf('TeamTileDto')).toContain('newHires');
    expect(declaredFields('unit-dashboard.ts', 'TeamTile')).toContain('newHires');
  });

  it('P19.7-T2 AC-12 a lead carries its proposals, GET /leads takes hasProposal, and Riwayat’s entries say their kind', () => {
    expect(propertiesOf('LeadResponseDto')).toContain('proposals');
    expect(declaredFields('leads.ts', 'Lead')).toContain('proposals');
    const query = (doc.paths['/api/v1/leads'].get.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name);
    expect(query).toContain('hasProposal');
    // The history's item, whatever the document names it: a stage move or a proposal made (AC-11).
    const history = doc.components.schemas.LeadDetailResponseDto.properties!.history;
    const item = history.items?.$ref ? doc.components.schemas[history.items.$ref.split('/').pop()!] : history.items;
    expect(Object.keys(item?.properties ?? {})).toEqual(expect.arrayContaining(['kind', 'at', 'proposalId', 'products']));
    expect(declaredFields('leads.ts', 'LeadProposalNote')).toEqual(['kind', 'at', 'proposalId', 'products']);
  });

  it('UI-105 LeadDetail’s own field is documented on LeadDetailResponseDto, and the lead’s it extends', () => {
    const documented = new Set(propertiesOf('LeadDetailResponseDto'));
    expect(documented.has('history')).toBe(true);
    expect(declaredFields('leads.ts', 'Lead').filter((f) => !documented.has(f))).toEqual([]);
  });

  it('CampaignDetail’s own fields are documented on CampaignDetailDto, and the card’s it extends', () => {
    const documented = new Set(propertiesOf('CampaignDetailDto'));
    expect(['description', 'can', 'progress'].filter((f) => !documented.has(f))).toEqual([]);
    expect(declaredFields('campaigns.ts', 'CampaignCard').filter((f) => !documented.has(f))).toEqual([]);
  });

  it('every route the campaigns client calls is in the document, with its method', async () => {
    const { vi } = await import('vitest');
    const campaigns = await import('./campaigns');
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push(`${(init.method ?? 'GET').toLowerCase()} ${new URL(url).pathname.replace('/api/v1', '')}`);
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }));
    try {
      await campaigns.readCampaigns();
      await campaigns.readCampaign('CODE');
      await campaigns.chaseCampaign('CODE');
      await campaigns.unchaseCampaign('CODE');
      await campaigns.readChasing();
      await campaigns.readChasing('m1');
    } finally {
      vi.unstubAllGlobals();
    }

    expect(sent).toHaveLength(6);
    const routes = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => ({ method, path: path.replace('/api/v1', '') })));
    const unknown = sent.filter((call) => {
      const [method, path] = call.split(' ');
      const asCalled = path.split('/').map((seg) => (['CODE', 'm1'].includes(seg) ? '*' : seg)).join('/');
      return !routes.some((r) => r.method === method && matches(asCalled, new Set([r.path])));
    });
    expect(unknown).toEqual([]);
  });
});

/**
 * P18.3-T1, P18.3-T2; since P19.19-T3 the KPM Overview's: **the compliance read** (`GET /kpm/overview/compliance`), held to its shape as
 * campaigns' are — every chip, tab, picker, card and cell on the screen is read straight off these. A field the
 * screen declares always there is one the document requires, one it marks `nullable` is typed `| null`, and a
 * category, phase, kind or rung it names is spelled with exactly the document's values.
 *
 * *Red until `backend/openapi.json` is regenerated with the read's DTOs* — the lead's step (P18.3-T3).
 */
const COMPLIANCE_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  // *Since P19.19-T3 (ADR-0272 §6):* the KPM Overview's compliance cards and the card a reader opens.
  ['kpm-overview.ts', 'ComplianceView', 'ComplianceViewDto'],
  ['kpm-overview.ts', 'ComplianceCard', 'ComplianceCardDto'],
  ['kpm-overview.ts', 'ComplianceCatalog', 'ComplianceCatalogDto'],
  ['kpm-overview.ts', 'ComplianceTrainingCategory', 'ComplianceTrainingCategoryDto'],
  ['kpm-overview.ts', 'ComplianceSkill', 'ComplianceTrainingSkillDto'],
  ['kpm-overview.ts', 'ComplianceModule', 'ComplianceTrainingModuleDto'],
  ['kpm-overview.ts', 'ComplianceEvent', 'ComplianceEventEntryDto'],
  ['kpm-overview.ts', 'ComplianceCampaign', 'ComplianceCampaignEntryDto'],
  ['kpm-overview.ts', 'ComplianceSelected', 'ComplianceSelectedDto'],
  ['kpm-overview.ts', 'ComplianceCell', 'ComplianceCellRowDto'],
  ['kpm-overview.ts', 'ComplianceThresholds', 'ComplianceThresholdsDto'],
];

describe('the compliance tree’s types match the API document (P18.3-T1, P18.3-T2)', () => {
  it.each(COMPLIANCE_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(COMPLIANCE_PAIRS)('%s › %s is shaped as %s promises: required, nullable, and the values it names', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      const ourValues = literalsOf(file, field.type);
      if (theirValues.length > 0 && ourValues !== null && [...ourValues].sort().join() !== [...theirValues].sort().join()) {
        problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('the screen’s one read is in the document, a GET', async () => {
    const { vi } = await import('vitest');
    const compliance = await import('./kpm-overview');
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push(`${(init.method ?? 'GET').toLowerCase()} ${new URL(url).pathname.replace('/api/v1', '')}`);
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }));
    try {
      await compliance.readOverviewCompliance({ category: 'events', item: 'ev-1' });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(sent).toEqual(['get /kpm/overview/compliance']);
    expect(Object.keys(doc.paths['/api/v1/kpm/overview/compliance'] ?? {})).toEqual(['get']);
  });

  it('the read takes the three parameters the screen sends, and no others — the custom group since P19.3-T3 AC-15', () => {
    const parameters = doc.paths['/api/v1/kpm/overview/compliance']?.get.parameters ?? [];
    expect(parameters.filter((p) => p.in === 'query').map((p) => p.name).sort()).toEqual(['category', 'group', 'item']);
  });
});

/**
 * P13.2-T2, P19.23-T5 (ADR-0279): *Langganan & akses*' reads, held to their shapes as the activation's are. The screen
 * prices every figure from these fields, so one renamed on the server would price nothing in the browser.
 */
const BILLING_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['billing.ts', 'BillingPrices', 'BillingPricesDto'],
  // P19.23-T5 AC-4 (ADR-0279 §6; Pricing Simple): *Langganan per KPM* — the summary and the rows.
  ['billing.ts', 'BillingKpmList', 'BillingKpmListDto'],
  ['billing.ts', 'BillingKpmRow', 'BillingKpmRowDto'],
  ['billing.ts', 'BillingSummary', 'BillingSummaryDto'],
];

describe('Langganan & akses’ types match the API document (P13.2-T2, P19.23-T5)', () => {
  it.each(BILLING_PAIRS)('%s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it.each(BILLING_PAIRS)('%s › %s is shaped as %s promises: required, nullable, its values', (file, ours, theirs) => {
    const schema = doc.components.schemas[theirs];
    const required = new Set(schema.required ?? []);
    const problems: string[] = [];
    for (const field of declaredTypes(file, ours)) {
      const prop = schema.properties?.[field.name] ?? {};
      if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
      if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
      const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
      if (theirValues.length > 0 && [...(literalsOf(file, field.type) ?? [])].sort().join() !== [...theirValues].sort().join()) {
        problems.push(`${field.name}: ${field.type} against ${theirValues.join('|')}`);
      }
    }
    expect(problems).toEqual([]);
  });

  /*
   * *Changed 2026-11-20 (P19.23-T5; ADR-0279):* the prices read, *Langganan per KPM* and *Konfirmasi paket* — a `PUT`.
   * *Buat PDF* (`POST /admin/billing/offer`) goes through `apiBlob`, which this reader does not see; the API consumer gate
   * holds it. The quote sent by email (`POST /admin/tenants/:kpmId/quote`) is retired:
   * *Kirim penawaran* is a WhatsApp link (OD-359).
   */
  it('P19.23-T5 the screens’ calls are the prices, the KPMs and a confirmed package, each in the document', () => {
    const paths = new Set(Object.keys(doc.paths).map((p) => p.replace('/api/v1', '')));
    const called = callsIn(readFileSync(join(__dirname, 'billing.ts'), 'utf8'));
    expect(called).toEqual(['/admin/billing/prices', '/admin/billing/kpms', '/admin/billing/kpms/*/subscription']);
    expect(called.filter((p) => !matches(p, paths))).toEqual([]);
    expect(Object.keys(doc.paths['/api/v1/admin/billing/prices'])).toEqual(['get']);
    expect(Object.keys(doc.paths['/api/v1/admin/billing/kpms'])).toEqual(['get']);
    expect(Object.keys(doc.paths['/api/v1/admin/billing/kpms/{kpmId}/subscription'])).toEqual(['put']);
    expect(Object.keys(doc.paths['/api/v1/admin/billing/offer'])).toEqual(['post']);
    expect(doc.paths['/api/v1/admin/tenants/{kpmId}/quote']).toBeUndefined();
    const query = (doc.paths['/api/v1/admin/billing/kpms'].get.parameters ?? []).filter((q) => q.in === 'query');
    expect(query.map((q) => q.name).sort()).toEqual(['filter']);
  });
});

/**
 * P18.1-T2, P18.1-T3: **the forum's routes**, read off the client as it calls them — each call made against a
 * stubbed `fetch`, its method and path recorded — so the path is the one the browser sends, with its ids and
 * its query filled in, which reading the source for string literals would not show. Each must be a route of
 * the document with that method. And `MeetingView`'s own fields, which the pairs above cannot reach through `extends`.
 */
describe('the forum’s routes match the API document (P18.1-T2, P18.1-T3, P19.22-T8)', () => {
  it('every route the forum’s client calls is in the document, with its method', async () => {
    const { vi } = await import('vitest');
    const forum = await import('./leader-meetings');
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push(`${(init.method ?? 'GET').toLowerCase()} ${new URL(url).pathname.replace('/api/v1', '')}`);
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }));
    try {
      await forum.readMeetings();
      await forum.createMeeting({ date: '2026-10-13', time: '14:00' });
      await forum.readMeeting('m1');
      await forum.rescheduleMeeting('m1', { time: '15:00', version: 1 });
      await forum.deleteMeeting('m1', 1);
      await forum.addAgendaItem('m1', { text: 'x' });
      await forum.saveAgendaItem('m1', 'a1', { done: true, version: 1 });
      await forum.addActionItem('m1', { text: 'x' });
      await forum.saveActionItem('m1', 'x1', { status: 'doing', version: 1 });
      await forum.removeActionItem('m1', 'x1', 1);
      await forum.createShareLink('m1');
      await forum.readSharedMeeting('tok');
    } finally {
      vi.unstubAllGlobals();
    }

    expect(sent).toHaveLength(12);
    const routes = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => ({ method, path: path.replace('/api/v1', '') })));
    const unknown = sent.filter((call) => {
      const [method, path] = call.split(' ');
      const asCalled = path.split('/').map((seg) => (['m1', 'a1', 'x1', 'tok'].includes(seg) ? '*' : seg)).join('/');
      return !routes.some((r) => r.method === method && matches(asCalled, new Set([r.path])));
    });
    expect(unknown).toEqual([]);
  });

  /** *Red until `backend/openapi.json` is regenerated with P19.22-T8's DTOs* — the lead's step. */
  it('MeetingView’s own fields are documented on MeetingViewDto', () => {
    const own = ['version', 'coreLeaders', 'people', 'agenda', 'actionItems', 'writtenIn', 'via', 'can', 'limits'];
    const documented = new Set(propertiesOf('MeetingViewDto'));
    expect(own.filter((f) => !documented.has(f))).toEqual([]);
    // And the card's, which it extends.
    expect(declaredFields('leader-meetings.ts', 'MeetingCard').filter((f) => !documented.has(f))).toEqual([]);
  });
});

/**
 * P18.3-T2 AC-5, AC-8: **the override of a final campaign standing** — its two writes and their answer, held to
 * their shape as the campaigns' are. The answer's `override` and its `by` are reached through the document's own
 * `$ref`s, so their schema names are the generator's, not ours to guess; and the reason's bound on screen is the
 * one both writes validate. The routes are read off the client as it calls them, the forum's way.
 */
const OVERRIDE_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['standing-override.ts', 'StandingOverrideResult', 'StandingOverrideResultDto'],
];

type Wrapped = Schema & { allOf?: Schema[]; oneOf?: Schema[] };
type Operation = { requestBody?: { content?: Record<string, { schema?: Wrapped }> } };

/** The schema a property or a body names: its `$ref`, directly or through the generator's wrapper for a nullable one. */
function refOf(schema: Wrapped | undefined): string {
  const ref = schema?.$ref ?? schema?.allOf?.find((s) => s.$ref)?.$ref ?? schema?.oneOf?.find((s) => s.$ref)?.$ref;
  if (!ref) throw new Error(`no $ref in ${JSON.stringify(schema)}`);
  return ref.split('/').pop()!;
}

/** Ours against theirs: a field read as always there is required, one documented nullable is `| null`, values match. */
function shapeProblems(file: string, ours: string, theirs: string): string[] {
  const schema = doc.components.schemas[theirs];
  const required = new Set(schema.required ?? []);
  const documented = new Set(Object.keys(schema.properties ?? {}));
  const problems: string[] = [];
  for (const field of declaredTypes(file, ours)) {
    if (!documented.has(field.name)) {
      problems.push(`${field.name}: not documented`);
      continue;
    }
    const prop = (schema.properties?.[field.name] ?? {}) as Wrapped;
    if (!field.optional && !required.has(field.name)) problems.push(`${field.name}: declared always there, documented optional`);
    if (prop.nullable && !field.nullable) problems.push(`${field.name}: documented nullable, declared without | null`);
    const theirValues = (prop.enum ?? []).filter((v): v is string => typeof v === 'string');
    const ourValues = literalsOf(file, field.type);
    if (theirValues.length > 0 && ourValues !== null && [...ourValues].sort().join() !== [...theirValues].sort().join()) {
      problems.push(`${field.name}: ${[...ourValues].sort().join('|')} against ${[...theirValues].sort().join('|')}`);
    }
  }
  return problems;
}

/** The override's route as the document spells it, whatever it names its two parameters. */
function overrideRoute(): Record<string, Operation> {
  const entry = Object.entries(doc.paths).find(([path]) =>
    matches('/api/v1/kpm/settings/campaigns/*/standings/*/override', new Set([path])));
  if (!entry) throw new Error('no override route in openapi.json');
  return entry[1] as unknown as Record<string, Operation>;
}

describe('the override’s types and routes match the API document (P18.3-T2)', () => {
  it.each(OVERRIDE_PAIRS)('%s › %s is shaped as %s promises: documented, required, nullable, its values', (file, ours, theirs) => {
    expect(shapeProblems(file, ours, theirs)).toEqual([]);
  });

  it('the answer’s override, and who set it, are documented as the tree’s cell reads them', () => {
    const override = refOf(doc.components.schemas.StandingOverrideResultDto.properties?.override);
    const by = refOf(doc.components.schemas[override].properties?.by);
    expect(shapeProblems('standing-override.ts', 'StandingOverride', override)).toEqual([]);
    expect(shapeProblems('standing-override.ts', 'OverrideActor', by)).toEqual([]);
  });

  it('the reason’s bound on screen is the one both writes validate', async () => {
    const { OVERRIDE_REASON_MAX } = await import('./standing-override');
    const route = overrideRoute();
    for (const method of ['put', 'delete']) {
      const body = refOf(route[method]?.requestBody?.content?.['application/json']?.schema);
      expect(doc.components.schemas[body].properties?.reason.maxLength, `${method} ${body}`).toBe(OVERRIDE_REASON_MAX);
    }
  });

  it('every route the override client calls is in the document, with its method', async () => {
    const { vi } = await import('vitest');
    const override = await import('./standing-override');
    const sent: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
      sent.push(`${(init.method ?? 'GET').toLowerCase()} ${new URL(url).pathname.replace('/api/v1', '')}`);
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }));
    try {
      await override.setOverride('CODE', 'm1', { status: 'qualified', reason: 'r' });
      await override.clearOverride('CODE', 'm1', { reason: 'r' });
    } finally {
      vi.unstubAllGlobals();
    }

    expect(sent).toEqual([
      'put /kpm/settings/campaigns/CODE/standings/m1/override',
      'delete /kpm/settings/campaigns/CODE/standings/m1/override',
    ]);
    const routes = Object.entries(doc.paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => ({ method, path: path.replace('/api/v1', '') })));
    const unknown = sent.filter((call) => {
      const [method, path] = call.split(' ');
      const asCalled = path.split('/').map((seg) => (['CODE', 'm1'].includes(seg) ? '*' : seg)).join('/');
      return !routes.some((r) => r.method === method && matches(asCalled, new Set([r.path])));
    });
    expect(unknown).toEqual([]);
  });
});

/**
 * UI V1 (Phase 18.11 T4): the Unit Dashboard's Activities read and the fields UI-028 added, held to the document as the
 * campaigns' shapes are.
 */
const UNIT_V1_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['unit-dashboard.ts', 'UnitActivitiesView', 'UnitActivitiesDto'],
  ['unit-dashboard.ts', 'ActivityPeriod', 'ActivityPeriodDto'],
  ['unit-dashboard.ts', 'ActivitiesPerson', 'ActivitiesPersonDto'],
  ['unit-dashboard.ts', 'ScopeTotals', 'ScopeTotalsDto'],
  ['unit-dashboard.ts', 'ActivitiesSection', 'ActivitiesSectionDto'],
  ['unit-dashboard.ts', 'ActivitiesRatios', 'ActivitiesRatiosDto'],
];

describe('UI V1 the Unit Dashboard’s Activities read matches the API document (Phase 18.11 T4)', () => {
  it.each(UNIT_V1_PAIRS)('UI-001 %s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it('P19.7-T2 AC-13 the row and its totals carry Proposal (PROPOSALS_MADE, ADR-0221 §7)', () => {
    // `UnitRow`'s body holds a `}` in a comment before its end, so only the document's side is read for the row.
    expect(propertiesOf('UnitRowDto')).toContain('proposalsMade');
    expect(propertiesOf('UnitTotalDto')).toContain('proposalsMade');
    expect(declaredFields('unit-dashboard.ts', 'UnitTotal')).toContain('proposalsMade');
  });

  it('UI-028 the row and its totals carry Closing; the view Last updated', () => {
    expect(propertiesOf('UnitRowDto')).toContain('closings');
    expect(propertiesOf('UnitTotalDto')).toContain('closings');
    expect(declaredFields('unit-dashboard.ts', 'UnitTotal')).toContain('closings');
    expect(propertiesOf('UnitDashboardDto')).toContain('lastUpload');
  });
});

/** P19.1-T6 (UI-155): the *Potensi* tab's two reads, and P19.1-T2's badge field and recruit link, held to the document. */
const POTENSI_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['unit-dashboard.ts', 'UnitPotensiView', 'UnitPotensiDto'],
  ['unit-dashboard.ts', 'PotensiHead', 'PotensiHeadDto'],
  ['unit-dashboard.ts', 'PotensiTiles', 'PotensiTilesDto'],
  ['unit-dashboard.ts', 'PotensiUnit', 'PotensiUnitDto'],
  ['unit-dashboard.ts', 'PotensiLeader', 'PotensiLeaderDto'],
  ['unit-dashboard.ts', 'PotensiPerson', 'PotensiPersonDto'],
  ['unit-dashboard.ts', 'PotensiRung', 'PotensiRungDto'],
  ['unit-dashboard.ts', 'PotensiAaCell', 'PotensiAaCellDto'],
  ['unit-dashboard.ts', 'PotensiRekrutCell', 'PotensiRekrutCellDto'],
  ['unit-dashboard.ts', 'PotensiTotals', 'PotensiTotalsDto'],
  ['unit-dashboard.ts', 'PotensiAaTotals', 'PotensiAaTotalsDto'],
  ['unit-dashboard.ts', 'PotensiRekrutTotals', 'PotensiRekrutTotalsDto'],
  ['unit-dashboard.ts', 'UnitPotensiPersonView', 'UnitPotensiPersonDto'],
  ['unit-dashboard.ts', 'PotensiSheetPerson', 'PotensiSheetPersonDto'],
  ['unit-dashboard.ts', 'PotensiSheetUnit', 'PotensiSheetUnitDto'],
  ['unit-dashboard.ts', 'PotensiSalesLead', 'PotensiSalesLeadDto'],
  ['unit-dashboard.ts', 'PotensiKandidat', 'PotensiKandidatDto'],
];

describe('P19.1 the Potensi reads, the badge and the recruit link match the API document', () => {
  it.each(POTENSI_PAIRS)('P19.1-T6 AC-1 %s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it('P19.1-T2 AC-8 the lead carries closedThisMonth; P19.1-T6 AC-7 + Add agent takes recruitLeadId', () => {
    expect(propertiesOf('LeadResponseDto')).toContain('closedThisMonth');
    expect(declaredFields('leads.ts', 'Lead')).toContain('closedThisMonth');
    expect(propertiesOf('AddAgentDto')).toContain('recruitLeadId');
    expect(declaredFields('invites.ts', 'AddAgentInput')).toContain('recruitLeadId');
  });
});

/**
 * UI V1 (Phase 18.11 T11): Home's one read, `GET /home`, held to the document as the Unit Dashboard's shapes are — every
 * field the screen reads is one the API sends (UI-100, UI-101).
 */
const HOME_PAIRS: ReadonlyArray<[file: string, ours: string, theirs: string]> = [
  ['home.ts', 'HomeView', 'HomeDto'],
  ['home.ts', 'HomeNow', 'HomeNowDto'],
  ['home.ts', 'HomeQuote', 'HomeQuoteDto'],
  ['home.ts', 'HomeDay', 'HomeDayDto'],
  ['home.ts', 'HomeActivity', 'HomeActivityDto'],
  ['home.ts', 'HomeSchedule', 'HomeScheduleDto'],
  // P19.11-T1 AC-3: *Aksi hari ini*'s rows carry the Calendar's own task, entry and joined event (`CALENDAR_PAIRS`).
  ['home.ts', 'HomeTaskAction', 'HomeTaskActionDto'],
  ['home.ts', 'HomeEntryAction', 'HomeEntryActionDto'],
  ['home.ts', 'HomeEventAction', 'HomeEventActionDto'],
  ['home.ts', 'HomeCountOf', 'HomeCountOfDto'],
  ['home.ts', 'HomeSplit', 'HomeSplitDto'],
  ['home.ts', 'HomeTeamPerson', 'HomeTeamPersonDto'],
  ['home.ts', 'HomeLeader', 'HomeLeaderDto'],
  // P19.18-T4 (ADR-0271 §7): the whole office for its Owner or an Admin, and *Active Agent* from the upload.
  ['home.ts', 'HomeActiveAgent', 'HomeActiveAgentDto'],
  ['home.ts', 'HomeOfficeTeam', 'HomeOfficeTeamDto'],
  ['home.ts', 'HomeTeamUnit', 'HomeTeamUnitDto'],
  ['home.ts', 'HomeTeamUnitLeader', 'HomeTeamUnitLeaderDto'],
  // P19.36 (ADR-0295): the 20 quotes, the agent's fourth tile, and the welcome tour.
  ['home.ts', 'HomeQuoteText', 'HomeQuoteTextDto'],
  ['home.ts', 'HomeAgentTile', 'HomeAgentTileDto'],
  ['home.ts', 'TourView', 'TourDto'],
];

describe('UI V1 Home’s read matches the API document (Phase 18.11 T11)', () => {
  it.each(HOME_PAIRS)('UI-100 %s › %s ⊆ %s', (file, ours, theirs) => {
    const documented = new Set(propertiesOf(theirs));
    expect(declaredFields(file, ours).filter((f) => !documented.has(f))).toEqual([]);
  });

  it('UI-100 the client reads GET /home, which the document has', () => {
    expect(doc.paths['/api/v1/home']?.get).toBeDefined();
  });

  it('P19.36-T2 AC-1 the client reads and walks the welcome tour, GET and POST /home/tour, which the document has', () => {
    expect(doc.paths['/api/v1/home/tour']?.get).toBeDefined();
    expect(doc.paths['/api/v1/home/tour']?.post).toBeDefined();
  });
});

/*
 * **P19.11-T5 (UX-13): the Summary's leads are `/leads`' rows** — the shared lead card draws them and its sheet opens them,
 * so each row is the list's own shape, and `shown` is the server's top five (`SUMMARY.LEADS_SHOWN`), never re-declared
 * here. `Summary.leads` is declared inline, so its fields are held to `SummaryLeadsDto` by name.
 */
describe('P19.11-T5 the Summary’s leads match the API document', () => {
  const leads = () => doc.components.schemas.SummaryLeadsDto;

  it('P19.11-T5 AC-4 each row is GET /leads’ row, LeadResponseDto', () => {
    expect(leads()?.properties?.rows?.items?.$ref).toBe('#/components/schemas/LeadResponseDto');
  });

  it('P19.11-T5 AC-2 AC-4 Summary.leads › rows, total, shown, unitOpen ⊆ SummaryLeadsDto', () => {
    const src = readFileSync(join(__dirname, 'summary.ts'), 'utf8');
    const inline = /^\s{2}leads: \{ ([^}]*) \};/m.exec(src);
    expect(inline).not.toBeNull();
    const fields = [...inline![1].matchAll(/(\w+)\??:/g)].map((m) => m[1]);
    expect(fields).toEqual(['rows', 'total', 'shown', 'unitOpen']);
    const documented = new Set(propertiesOf('SummaryLeadsDto'));
    expect(fields.filter((f) => !documented.has(f))).toEqual([]);
  });
});

/**
 * **P19.15-T1: the two numbers the frontend mirrors of the premium tables are the backend's** (invariant §7): the card's
 * wait before it saves, so before the server calculates (`RECALC_DEBOUNCE_MS`), and how many test profiles activation
 * asks for (`TEST_PROFILES`). Read out of the constants module, as the languages are above; a change in one repository
 * and not the other fails here.
 */
describe('the premium tables’ mirrored constants are the backend’s (P19.15-T1)', () => {
  const backend = readFileSync(
    join(__dirname, '..', '..', '..', 'backend', 'src', 'domain', 'constants', 'product-data.ts'), 'utf8',
  );

  it('PROPOSAL_RECALC_MS is PRODUCT_DATA.RECALC_DEBOUNCE_MS', () => {
    expect(Number(/^\s*RECALC_DEBOUNCE_MS: (\d+),$/m.exec(backend)?.[1])).toBe(PROPOSAL_RECALC_MS);
  });

  it('RATE_TEST_PROFILES is PRODUCT_DATA.TEST_PROFILES', () => {
    expect(Number(/^\s*TEST_PROFILES: (\d+),$/m.exec(backend)?.[1])).toBe(RATE_TEST_PROFILES);
  });
});
