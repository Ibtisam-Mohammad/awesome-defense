import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/source-code-pro/wght.css";
import { registerSW } from "virtual:pwa-register";
import { drawFlow } from "./flow.js";
import "./styles.css";

const PAGE_SIZE = 48;
const MAX_COMPARE_RESOURCES = 4;
const REPOSITORY_URL = "https://github.com/Ibtisam-Mohammad/awesome-defense";
const SHORTLIST_KEY = "awesome-defence-shortlist";
const APP_MODES = new Set(["catalogue", "workflows", "compare", "compatibility", "evidence"]);

const elements = {
  aboutClose: document.querySelector("#about-close"),
  aboutDialog: document.querySelector("#about-dialog"),
  aboutOpeners: document.querySelectorAll("[data-open-about]"),
  activeFilterRow: document.querySelector("#active-filter-row"),
  activeFilters: document.querySelector("#active-filters"),
  appModeLinks: document.querySelectorAll("[data-app-mode]"),
  clearFilters: document.querySelector("#clear-filters"),
  compareAdd: document.querySelector("#compare-resource-add"),
  compareOutput: document.querySelector("#comparison-output"),
  comparePicker: document.querySelector("#compare-resource-picker"),
  compareSearch: document.querySelector("#compare-search"),
  compareSelection: document.querySelector("#compare-selection"),
  compareStatus: document.querySelector("#compare-status"),
  compatibilityEvidenceFilter: document.querySelector("#compatibility-evidence-filter"),
  compatibilityList: document.querySelector("#compatibility-list"),
  compatibilityMap: document.querySelector("#compatibility-map"),
  compatibilityMapCaption: document.querySelector("#compatibility-map-caption"),
  compatibilitySearch: document.querySelector("#compatibility-search"),
  compatibilityStatus: document.querySelector("#compatibility-status"),
  compatibilityToolFilter: document.querySelector("#compatibility-tool-filter"),
  domainCountLabel: document.querySelector("#domain-count-label"),
  domainNav: document.querySelector("#domain-nav"),
  evidenceClassFilter: document.querySelector("#evidence-class-filter"),
  evidenceClassIndex: document.querySelector("#evidence-class-index"),
  evidenceMetrics: document.querySelector("#evidence-metrics"),
  evidenceSourceList: document.querySelector("#evidence-source-list"),
  evidenceStatus: document.querySelector("#evidence-status"),
  featuredOnly: document.querySelector("#featured-only"),
  grid: document.querySelector("#resource-grid"),
  gridView: document.querySelector("#grid-view"),
  listView: document.querySelector("#list-view"),
  loadMore: document.querySelector("#load-more"),
  loadMoreRow: document.querySelector("#load-more-row"),
  mobileDomain: document.querySelector("#mobile-domain"),
  mobileGroup: document.querySelector("#mobile-group"),
  mobileMode: document.querySelector("#mobile-mode"),
  modeSections: document.querySelectorAll("[data-mode-section]"),
  resourceDialog: document.querySelector("#resource-dialog"),
  resourceDialogClose: document.querySelector("#resource-dialog-close"),
  resourceDialogContent: document.querySelector("#resource-dialog-content"),
  resultCount: document.querySelector("#catalogue-title"),
  savedFilterCount: document.querySelector("#saved-filter-count"),
  savedOnly: document.querySelector("#saved-only"),
  search: document.querySelector("#catalog-search"),
  searchClear: document.querySelector("#search-clear"),
  shortlistClose: document.querySelector("#shortlist-close"),
  shortlistContent: document.querySelector("#shortlist-content"),
  shortlistCopy: document.querySelector("#shortlist-copy"),
  shortlistCount: document.querySelector("#shortlist-count"),
  shortlistDialog: document.querySelector("#shortlist-dialog"),
  shortlistDownload: document.querySelector("#shortlist-download"),
  shortlistOpen: document.querySelector("#shortlist-open"),
  shownCount: document.querySelector("#shown-count"),
  sortOrder: document.querySelector("#sort-order"),
  statusToast: document.querySelector("#status-toast"),
  tagFilters: document.querySelector("#tag-filters"),
  themeToggle: document.querySelector("#theme-toggle"),
  workflowCountLabel: document.querySelector("#workflow-count-label"),
  workflowDetail: document.querySelector("#workflow-detail"),
  workflowIndex: document.querySelector("#workflow-index"),
  workflowNavCount: document.querySelector("#workflow-nav-count"),
};

function readPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storePreference(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Keep the in-memory selection even if the browser denies access or is full.
    return false;
  }
}

const factFilters = [...document.querySelectorAll("select[data-fact]")];
const workflowResults = document.querySelector("#workflow-results");
const state = {
  catalogue: null,
  compareIds: [],
  facts: {},
  compatibilityEvidence: "",
  compatibilityQuery: "",
  compatibilityTool: "",
  evidenceClass: "",
  featured: false,
  group: "",
  mode: "catalogue",
  query: "",
  resourceId: "",
  saved: new Set(),
  savedOnly: false,
  section: "",
  sort: "curated",
  tags: new Set(),
  view: readPreference("awesome-defence-view") === "grid" ? "grid" : "list",
  visible: PAGE_SIZE,
  workflowId: "",
};

const indexes = {
  compatibility: new Map(),
  groups: new Map(),
  resources: new Map(),
  sections: new Map(),
  workflowSources: new Map(),
  workflows: new Map(),
};

let toastTimer;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function canUseViewTransition() {
  return Boolean(document.startViewTransition)
    && !reducedMotion.matches
    && document.visibilityState === "visible";
}

function updateWithTransition(update, type) {
  if (!canUseViewTransition()) {
    update();
    return;
  }

  document.documentElement.dataset.viewTransition = type;
  const transition = document.startViewTransition(update);
  // Starting a new transition interrupts the previous animation but still applies its update.
  transition.ready.catch((error) => {
    if (error.name !== "AbortError") console.warn("View transition unavailable", error);
  });
  transition.finished.finally(() => {
    if (document.documentElement.dataset.viewTransition === type) {
      delete document.documentElement.dataset.viewTransition;
    }
  });
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"></use></svg>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

const SMALL_WORDS = new Set(["and", "or", "of", "the", "for", "with", "in", "to", "on", "a", "an", "by", "at"]);

function displayTitle(title) {
  return String(title).split(" ").map((word, index) => (
    index > 0 && SMALL_WORDS.has(word.toLowerCase()) ? word.toLowerCase() : word
  )).join(" ");
}

function initials(name) {
  const words = name.match(/[A-Za-z0-9]+/g) || ["AD"];
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

function resultLabel(count) {
  return `${count.toLocaleString()} ${count === 1 ? "resource" : "resources"}`;
}

function toneFor(resource) {
  if (resource.tags.includes("Dataset")) return "orange";
  if (resource.tags.includes("HW")) return "acid";
  if (resource.tags.includes("Standard")) return "blue";
  if (resource.tags.includes("Paper")) return "magenta";
  if (resource.tags.includes("Index")) return "green";
  return "ink";
}

function resourceMark(resource, modifier = "") {
  const avatar = resource.githubOwner
    ? `<img class="resource-avatar" src="https://github.com/${encodeURIComponent(resource.githubOwner)}.png?size=80" width="48" height="48" alt="" loading="lazy" data-avatar />`
    : "";
  return `<div class="resource-mark ${modifier}" aria-hidden="true">
    <span>${escapeHtml(initials(resource.name))}</span>
    ${avatar}
  </div>`;
}

function loadSavedIds() {
  try {
    const stored = JSON.parse(readPreference(SHORTLIST_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((value) => typeof value === "string") : [];
  } catch {
    return [];
  }
}

function persistSavedIds() {
  return storePreference(SHORTLIST_KEY, JSON.stringify([...state.saved]));
}

function buildIndexes() {
  indexes.compatibility = new Map(
    state.catalogue.compatibility.map((edge) => [edge.id, edge]),
  );
  indexes.groups = new Map(state.catalogue.groups.map((group) => [group.id, group]));
  indexes.resources = new Map(state.catalogue.resources.map((resource) => [resource.id, resource]));
  indexes.sections = new Map(state.catalogue.sections.map((section) => [section.title, section]));
  indexes.workflowSources = new Map(
    state.catalogue.workflowSources.map((source) => [source.id, source]),
  );
  indexes.workflows = new Map(
    state.catalogue.workflows.map((workflow) => [workflow.id, workflow]),
  );

  state.saved = new Set(loadSavedIds().filter((id) => indexes.resources.has(id)));
}

function defaultCompareIds() {
  const pointCloudWorkflow = indexes.workflows.get("odm-point-cloud-to-qgis");
  const fallback = state.catalogue.workflows[0];
  return [...(pointCloudWorkflow?.resourceIds || fallback?.resourceIds || [])]
    .filter((id) => indexes.resources.has(id))
    .slice(0, 3);
}

function readUrlState({ keepComparison = false } = {}) {
  const params = new URLSearchParams(window.location.search);
  const availableTags = new Set(state.catalogue.tags.map((tag) => tag.name));
  const section = params.get("section") || "";
  const group = params.get("group") || "";
  const resourceId = params.get("resource") || "";
  const workflowId = params.get("workflow") || "";
  const requestedMode = params.get("mode") || "catalogue";
  state.mode = APP_MODES.has(requestedMode) ? requestedMode : "catalogue";
  if (state.mode === "workflows" && !indexes.workflows.size) state.mode = "catalogue";
  state.workflowId = indexes.workflows.has(workflowId)
    ? workflowId
    : state.catalogue.workflows[0]?.id || "";
  const compareIds = (params.get("compare") || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id, index, values) => indexes.resources.has(id) && values.indexOf(id) === index)
    .slice(0, MAX_COMPARE_RESOURCES);
  // Closing a dialog must keep edits made inside it, even when the list is now empty.
  if (!keepComparison && (state.mode === "compare" || params.has("compare"))) state.compareIds = compareIds;
  for (const select of factFilters) {
    const key = select.dataset.fact;
    const value = params.get(key);
    state.facts[key] = [...select.options].some((option) => option.value === value) ? value : "";
  }
  state.compatibilityQuery = params.get("cq") || "";
  state.compatibilityTool = mappedTools().has(params.get("ct")) ? params.get("ct") : "";
  state.compatibilityEvidence = state.catalogue.evidenceTypes[params.get("ce")]
    ? params.get("ce")
    : "";
  state.evidenceClass = state.catalogue.evidenceClasses[params.get("class")]
    ? params.get("class")
    : "";

  state.query = params.get("q") || "";
  state.section = indexes.sections.has(section) ? section : "";
  state.group = indexes.groups.has(group) ? group : "";
  if (state.section && state.group && indexes.sections.get(state.section).groupId !== state.group) {
    state.group = "";
  }
  state.tags = new Set(
    (params.get("tags") || "")
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => availableTags.has(tag)),
  );
  state.featured = params.get("featured") === "1";
  state.savedOnly = params.get("saved") === "1";
  state.resourceId = indexes.resources.has(resourceId) ? resourceId : "";
  state.sort = params.get("sort") === "az" ? "az" : "curated";
  if (["grid", "list"].includes(params.get("view"))) state.view = params.get("view");
  state.visible = history.state?.visible || PAGE_SIZE;
}

function writeUrlState(mode = "replace") {
  const params = new URLSearchParams();
  if (state.mode !== "catalogue") params.set("mode", state.mode);
  if (state.mode === "workflows") {
    if (state.workflowId && state.workflowId !== state.catalogue.workflows[0]?.id) {
      params.set("workflow", state.workflowId);
    }
  } else if (state.mode === "compare") {
    if (state.compareIds.length) params.set("compare", state.compareIds.join(","));
  } else if (state.mode === "compatibility") {
    if (state.compatibilityQuery) params.set("cq", state.compatibilityQuery);
    if (state.compatibilityTool) params.set("ct", state.compatibilityTool);
    if (state.compatibilityEvidence) params.set("ce", state.compatibilityEvidence);
  } else if (state.mode === "evidence") {
    if (state.evidenceClass) params.set("class", state.evidenceClass);
  } else {
    if (state.query) params.set("q", state.query);
    for (const [key, value] of Object.entries(state.facts)) {
      if (value) params.set(key, value);
    }
    if (state.group) params.set("group", state.group);
    if (state.section) params.set("section", state.section);
    if (state.tags.size) params.set("tags", [...state.tags].join(","));
    if (state.featured) params.set("featured", "1");
    if (state.savedOnly) params.set("saved", "1");
    if (state.sort !== "curated") params.set("sort", state.sort);
    if (state.view !== "list") params.set("view", state.view);
  }
  if (state.resourceId) params.set("resource", state.resourceId);
  const query = params.toString();
  const hash = location.hash.startsWith("#handoff-") && state.mode !== "compatibility" ? "" : location.hash;
  const url = `${window.location.pathname}${query ? `?${query}` : ""}${hash}`;
  const historyState = mode === "push" && state.resourceId
    ? { resourceDialog: true }
    : state.resourceId && history.state?.resourceDialog
      ? { resourceDialog: true }
      : {};
  historyState.visible = state.visible;
  history[`${mode}State`](historyState, "", url);
}

function normalize(value) {
  return value.toLocaleLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/\bopen-source\b/g, "open source");
}

function tagLabel(tag) {
  if (tag === "OSS") return "Open source";
  if (tag === "HW") return "Hardware";
  return tag;
}

function searchScore(resource, query) {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return 0;

  const name = normalize(resource.name);
  const description = normalize(resource.appearances.map((entry) => entry.description).join(" "));
  const sections = normalize(resource.sections.join(" "));
  const tags = normalize([...resource.tags, ...resource.tags.map(tagLabel)].join(" "));
  const groups = normalize(resource.groups.map((id) => indexes.groups.get(id)?.title || "").join(" "));
  const host = normalize(resource.host);
  const metadata = normalize([resource.github?.license, resource.github?.language].join(" "));
  const fullText = `${name} ${description} ${sections} ${tags} ${groups} ${host} ${metadata}`;

  if (!terms.every((term) => fullText.includes(term))) return -1;

  return terms.reduce((score, term) => {
    if (name === term) return score + 160;
    if (name.startsWith(term)) return score + 110;
    if (name.includes(term)) score += 80;
    if (tags.includes(term)) score += 28;
    if (sections.includes(term)) score += 22;
    if (groups.includes(term)) score += 16;
    if (description.includes(term)) score += 12;
    if (host.includes(term)) score += 6;
    return score;
  }, 0);
}

function factValue(resource, key) {
  const facts = resource.github;
  if (!facts) return "Unknown";
  if (key === "maintenance") {
    if (facts.archived) return "Archived";
    if (!facts.pushed) return "Unknown";
    const days = (Date.parse(state.catalogue.meta.githubFetched) - Date.parse(facts.pushed)) / 86400000;
    if (!Number.isFinite(days)) return "Unknown";
    return days <= 365 ? "Pushed within a year" : "Last push over a year ago";
  }
  return facts[key] && facts[key] !== "NOASSERTION" ? facts[key] : "Unknown";
}

function setupFactFilters() {
  for (const select of factFilters) {
    const key = select.dataset.fact;
    const values = uniqueValues(state.catalogue.resources.map((resource) => factValue(resource, key)));
    select.add(new Option("All", ""));
    for (const value of values.sort((a, b) => a.localeCompare(b))) select.add(new Option(value, value));
    select.addEventListener("change", () => {
      state.facts[key] = select.value;
      resetVisible();
      render();
    });
  }
  document.querySelector("#fact-note").textContent =
    `GitHub snapshot from ${formatReviewDate(state.catalogue.meta.githubFetched)}. Unknown includes entries without repository data.`;
}

function matchingWorkflows() {
  if (!state.query) return [];
  const terms = normalize(state.query).split(/\s+/).filter(Boolean);
  return state.catalogue.workflows.filter((workflow) => {
    const text = normalize([
      workflow.title, workflow.summary, workflow.outcome, workflow.category,
      ...workflow.resourceIds.map((id) => indexes.resources.get(id)?.name),
      ...workflow.requirements.map((item) => item.text),
      ...workflow.stages.flatMap((stage) => (stage.usageReports || []).map((id) => {
        const report = indexes.workflowSources.get(id);
        return [report.organisation, report.context, ...report.supports].join(" ");
      })),
      ...workflow.stages.flatMap((stage) => [stage.title, ...stage.inputs, ...stage.outputs]),
      ...workflow.handoffs.flatMap((edge) => [edge.artifact, edge.mapLabel, edge.label]),
    ].join(" "));
    return terms.every((term) => text.includes(term));
  });
}

function filteredResources(workflows) {
  const matches = [];
  const related = new Set(workflows.flatMap((workflow) => workflow.resourceIds));
  const facts = Object.entries(state.facts).filter(([, value]) => value);
  for (const resource of state.catalogue.resources) {
    if (facts.some(([key, value]) => factValue(resource, key) !== value)) continue;
    if (state.group && !resource.groups.includes(state.group)) continue;
    if (state.section && !resource.sections.includes(state.section)) continue;
    if (state.featured && !resource.featured) continue;
    if (state.savedOnly && !state.saved.has(resource.id)) continue;
    if ([...state.tags].some((tag) => !resource.tags.includes(tag))) continue;
    const score = searchScore(resource, state.query);
    if (score < 0 && !related.has(resource.id)) continue;
    matches.push({ resource, score });
  }

  matches.sort((left, right) => {
    if (state.sort === "az") return left.resource.name.localeCompare(right.resource.name);
    if (state.query && left.score !== right.score) return right.score - left.score;
    return left.resource.order - right.resource.order;
  });
  // Prioritise direct catalogue hits. Fall back to the recipe's tools for a task-only query.
  const direct = matches.filter((match) => match.score >= 0);
  return (direct.length ? direct : matches).map((match) => match.resource);
}

function renderDomainNavigation() {
  const allCount = state.catalogue.meta.resourceCount;

  const groups = state.catalogue.groups.map((group) => {
    const sectionLinks = group.sections.map((title) => {
      const section = indexes.sections.get(title);
      return `<button type="button" data-section="${escapeHtml(title)}" aria-pressed="false">
        <span>${escapeHtml(displayTitle(title))}</span>
        <span>${section.count.toLocaleString()}</span>
      </button>`;
    }).join("");

    return `<div class="domain-group" data-group-container="${escapeHtml(group.id)}" data-group-tone="${escapeHtml(group.tone)}">
      <button
        class="capability-button"
        type="button"
        data-filter-group="${escapeHtml(group.id)}"
        aria-pressed="false"
        title="${escapeHtml(group.description)}"
      >
        <span><b>${escapeHtml(displayTitle(group.shortTitle))}</b></span>
        <span>${group.count.toLocaleString()}</span>
      </button>
      <div class="domain-group-sections">${sectionLinks}</div>
    </div>`;
  }).join("");

  elements.domainNav.innerHTML = `<button class="all-domains-button" type="button" data-section="" aria-pressed="true">
    <span>All domains</span><span>${allCount.toLocaleString()}</span>
  </button>${groups}`;

  elements.mobileGroup.innerHTML = [
    `<option value="">All capabilities</option>`,
    ...state.catalogue.groups.map(
      (group) => `<option value="${escapeHtml(group.id)}">${escapeHtml(displayTitle(group.shortTitle))} (${group.count})</option>`,
    ),
  ].join("");
}

function renderMobileDomains(groupId) {
  if (elements.mobileDomain.dataset.group === groupId) return;
  elements.mobileDomain.dataset.group = groupId;
  const groups = groupId ? [indexes.groups.get(groupId)] : state.catalogue.groups;
  elements.mobileDomain.innerHTML = [
    `<option value="">All domains</option>`,
    ...groups.map((group) => `<optgroup label="${escapeHtml(displayTitle(group.shortTitle))}">
      ${group.sections.map((title) => {
        const section = indexes.sections.get(title);
        return `<option value="${escapeHtml(title)}">${escapeHtml(displayTitle(title))} (${section.count})</option>`;
      }).join("")}
    </optgroup>`),
  ].join("");
}

function renderTagFilters() {
  elements.tagFilters.innerHTML = state.catalogue.tags
    .filter((tag) => tag.count > 0)
    .map(
      (tag) => `<button
        type="button"
        class="tag-filter"
        data-tag="${escapeHtml(tag.name)}"
        aria-pressed="${state.tags.has(tag.name)}"
        title="${escapeHtml(tag.description)}"
      ><span><span class="sr-only">Filter by </span>${escapeHtml(tagLabel(tag.name))}</span></button>`,
    )
    .join("");
}

function formatReviewDate(value) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));
}

function evidenceBadge(type) {
  const definition = state.catalogue.evidenceTypes[type];
  if (!definition) return "";
  return `<span class="evidence-badge" data-evidence-type="${escapeHtml(type)}" title="${escapeHtml(definition.description)}">${escapeHtml(definition.label)}</span>`;
}

function evidenceClassBadge(classId) {
  const definition = state.catalogue.evidenceClasses[classId];
  if (!definition) return "";
  return `<span class="evidence-class-badge" data-evidence-class="${escapeHtml(classId)}" title="${escapeHtml(definition.description)}">
    ${escapeHtml(definition.label)}
  </span>`;
}

function reportContext(source) {
  if (source.evidenceClass !== "usage-report") return "";
  return `<p><strong>${escapeHtml(source.organisation)}</strong> · ${escapeHtml(formatReviewDate(source.published))}<br>${escapeHtml(source.context)}</p>`;
}

function sourceTypeLabel(typeId) {
  return state.catalogue.sourceTypes[typeId]?.label || typeId.replaceAll("-", " ");
}

function evidenceLinks(sourceIds, label) {
  const sources = sourceIds.map((id) => indexes.workflowSources.get(id)).filter(Boolean);
  if (!sources.length) return "";
  const groups = [];
  for (const source of sources) {
    const last = groups[groups.length - 1];
    if (last && last.publisher === source.publisher) last.sources.push(source);
    else groups.push({ publisher: source.publisher, sources: [source] });
  }
  const heading = label || (sources.length === 1 ? "Source" : "Sources");
  const links = groups.map((group) => {
    const titles = group.sources
      .map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)}</a>`)
      .join(", ");
    return `${escapeHtml(group.publisher)}, ${titles}`;
  }).join("; ");
  return `<p class="evidence-links"><span>${escapeHtml(heading)}:</span> ${links}</p>`;
}

function flowLegend(evidenceTypes) {
  const samples = { direct: "", "cross-source": " is-dashed" };
  return [...new Set(evidenceTypes)]
    .filter((type) => state.catalogue.evidenceTypes[type])
    .sort((left, right) => Object.keys(samples).indexOf(left) - Object.keys(samples).indexOf(right))
    .map((type) => `<span class="flow-legend-item" title="${escapeHtml(state.catalogue.evidenceTypes[type].description)}">
      <svg class="flow-legend-line${samples[type] ?? ""}" viewBox="0 0 28 8" width="28" height="8" aria-hidden="true"><path d="M0 4 H28" /></svg>
      ${escapeHtml(state.catalogue.evidenceTypes[type].label)}
    </span>`).join("");
}

function workflowGraph(workflow) {
  return {
    nodes: workflow.stages.map((stage, index) => {
      const resource = indexes.resources.get(stage.resourceId);
      return {
        id: stage.id,
        label: resource?.name || stage.title,
        badge: String(index + 1),
        href: `#workflow-step-${stage.id}`,
        data: { flowTarget: `workflow-step-${stage.id}` },
        ariaLabel: `Step ${index + 1}, ${resource?.name || ""}: ${stage.title}`,
        title: `Step ${index + 1}: ${stage.title}`,
      };
    }),
    edges: workflow.handoffs.map((handoff, index) => ({
      from: handoff.from,
      to: handoff.to,
      label: handoff.mapLabel,
      dashed: handoff.evidenceType !== "direct",
      href: `#workflow-handoff-${index + 1}`,
      data: { flowTarget: `workflow-handoff-${index + 1}` },
      ariaLabel: `${handoff.mapLabel} · Handoff of ${handoff.artifact}`,
      title: `${handoff.artifact} (${state.catalogue.evidenceTypes[handoff.evidenceType]?.label || handoff.evidenceType})`,
    })),
  };
}

function workflowDataList(title, items) {
  return `<div class="workflow-data-list">
    <strong>${escapeHtml(title)}</strong>
    <ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
  </div>`;
}

function renderWorkflowIndex() {
  const workflowCount = state.catalogue.workflows.length;
  elements.workflowCountLabel.textContent = `${workflowCount} ${workflowCount === 1 ? "workflow" : "workflows"}`;
  elements.workflowIndex.innerHTML = state.catalogue.workflows.map((workflow, index) => `
    <button
      type="button"
      data-workflow="${escapeHtml(workflow.id)}"
      aria-pressed="${workflow.id === state.workflowId}"
    >
      <span class="workflow-index-number">${index + 1}</span>
      <span>
        <strong>${escapeHtml(workflow.title)}</strong>
        <small>${escapeHtml(workflow.category)}</small>
      </span>
      ${icon("chevron")}
    </button>
  `).join("");
}

function renderWorkflowStage(stage, handoff, stageIndex) {
  const resource = indexes.resources.get(stage.resourceId);
  if (!resource) return "";
  const shownInChecks = new Set(stage.operatorChecks.flatMap((check) => check.evidence));
  const otherSources = stage.evidence.filter((id) => !shownInChecks.has(id));
  const stageBadge = stage.evidenceType === "direct" ? "" : evidenceBadge(stage.evidenceType);
  const checks = stage.operatorChecks.map((check) => `<li>
    ${icon("circle-check")}
    <div>
      <p>${escapeHtml(check.text)}</p>
      ${evidenceLinks(check.evidence)}
    </div>
  </li>`).join("");

  const handoffMarkup = handoff ? `<div class="workflow-handoff" id="workflow-handoff-${stageIndex + 1}" tabindex="-1" data-relationship-type="${escapeHtml(handoff.relationshipType)}">
    <div class="handoff-rail" aria-hidden="true">
      <span></span>
      <svg class="icon"><use href="#icon-file"></use></svg>
      <span></span>
    </div>
    <div class="handoff-content">
      <div class="handoff-heading">
        <div>
          <p>${escapeHtml(handoff.method)}</p>
          <h6>${escapeHtml(handoff.label)}</h6>
        </div>
        ${evidenceBadge(handoff.evidenceType)}
      </div>
      <p class="handoff-artifact"><span>What passes:</span> ${escapeHtml(handoff.artifact)}</p>
      <p class="handoff-explanation">${escapeHtml(handoff.explanation)}</p>
      ${evidenceLinks(handoff.evidence)}
    </div>
  </div>` : "";

  return `<li class="workflow-stage-item" id="workflow-step-${escapeHtml(stage.id)}" tabindex="-1">
    <section class="workflow-stage" aria-labelledby="workflow-stage-${escapeHtml(stage.id)}">
      <div class="workflow-stage-rail" aria-hidden="true">
        <span>${stageIndex + 1}</span>
      </div>
      <div class="workflow-stage-body">
        <header class="workflow-stage-heading">
          <div class="workflow-resource-identity">
            ${resourceMark(resource, "workflow-resource-mark")}
            <div>
              <p>${escapeHtml(displayTitle(resource.primarySection))}</p>
              <h5 id="workflow-stage-${escapeHtml(stage.id)}">${escapeHtml(stage.title)}</h5>
              <strong>${escapeHtml(resource.name)}</strong>
            </div>
          </div>
          ${stageBadge}
        </header>
        <p class="workflow-stage-purpose">${escapeHtml(stage.purpose)}</p>
        <div class="workflow-data-grid">
          ${workflowDataList("Inputs", stage.inputs)}
          ${workflowDataList("Outputs", stage.outputs)}
        </div>
        <div class="workflow-stage-actions">
          <a href="${escapeHtml(resource.url)}" target="_blank" rel="noreferrer">
            Open project ${icon("external")}
          </a>
          <button type="button" data-open-resource="${escapeHtml(resource.id)}">
            View in catalogue ${icon("arrow-right")}
          </button>
        </div>
        <div class="operator-checks">
          <strong>Before you move on</strong>
          <ul>${checks}</ul>
        </div>
        ${evidenceLinks(otherSources, "Also see")}
        ${(stage.usageReports || []).map((id) => {
          const source = indexes.workflowSources.get(id);
          return `<aside class="workflow-report">
            <h6>Reported use of ${escapeHtml(resource.name)}</h6>
            ${reportContext(source)}
            <p>${escapeHtml(source.supports.join(" "))}</p>
            ${evidenceLinks([id])}
          </aside>`;
        }).join("")}
      </div>
    </section>
    ${handoffMarkup}
  </li>`;
}

function renderWorkflow() {
  const workflow = indexes.workflows.get(state.workflowId);
  if (!workflow) {
    elements.workflowDetail.innerHTML = `<div class="empty-state error-state" role="alert">
      <span class="empty-index">ERR</span>
      <h3>Workflow not found</h3>
      <p>That workflow is not in the current data.</p>
    </div>`;
    return;
  }

  const stages = workflow.stages.map((stage, index) => (
    renderWorkflowStage(stage, workflow.handoffs[index], index)
  )).join("");
  const validation = workflow.validation.map((gate, index) => `<li>
    <span class="validation-number">${index + 1}</span>
    <div>
      <h5>${escapeHtml(gate.label)}</h5>
      <p>${escapeHtml(gate.detail)}</p>
      ${evidenceLinks(gate.evidence)}
    </div>
  </li>`).join("");
  const noteList = (items) => items.map((item) => `<li>
    <p>${escapeHtml(item.text)}</p>
    ${evidenceLinks(item.evidence)}
  </li>`).join("");
  const limitations = noteList(workflow.limitations);
  const run = workflow.reproduction;
  const feedback = new URLSearchParams({
    template: "workflow-feedback.yml",
    title: "Workflow feedback – " + workflow.title,
    workflow: workflow.id,
  });
  const alternatives = noteList(workflow.alternatives || []);
  const sampleData = (workflow.sampleData || []).map((sample) => `<li>
    <div>
      <span>${escapeHtml(sample.format)}</span>
      <h5>
        <a href="${escapeHtml(sample.url)}" target="_blank" rel="noreferrer">
          ${escapeHtml(sample.title)} ${icon("download")}
        </a>
      </h5>
      <p>${escapeHtml(sample.note)}</p>
      ${evidenceLinks(sample.evidence, "Listed in")}
    </div>
  </li>`).join("");
  const sources = workflow.sourceIds.map((id, index) => {
    const source = indexes.workflowSources.get(id);
    if (!source) return "";
    return `<li id="workflow-source-${escapeHtml(source.id)}">
      <span class="source-number">${index + 1}</span>
      <div>
        <h5>
          <a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">
            ${escapeHtml(source.title)} ${icon("external")}
          </a>
        </h5>
        <div class="source-ledger-meta">
          <p>${escapeHtml(source.publisher)} · checked ${escapeHtml(formatReviewDate(source.accessed))}</p>
          ${evidenceClassBadge(source.evidenceClass)}
        </div>
        ${reportContext(source)}
        <ul>${source.supports.map((claim) => `<li>${escapeHtml(claim)}</li>`).join("")}</ul>
      </div>
    </li>`;
  }).join("");

  elements.workflowDetail.innerHTML = `<div class="workflow-record">
    <header class="workflow-record-header">
      <div class="workflow-record-meta">
        <span>${escapeHtml(workflow.category)}</span>
      </div>
      <h3 id="workflow-detail-title">${escapeHtml(workflow.title)}</h3>
      <p class="workflow-summary">${escapeHtml(workflow.summary)}</p>
      <figure class="flow-map workflow-map">
        <div class="flow-canvas" id="workflow-map"></div>
        ${workflow.handoffs.some((handoff) => handoff.evidenceType !== "direct")
          ? `<figcaption class="flow-caption">${flowLegend(workflow.handoffs.map((handoff) => handoff.evidenceType))}</figcaption>`
          : ""}
      </figure>
      <dl class="workflow-facts">
        <div><dt>Steps</dt><dd>${workflow.stages.length}</dd></div>
        <div><dt>Tools</dt><dd>${workflow.resourceIds.length}</dd></div>
        <div><dt>Sources</dt><dd>${workflow.sourceIds.length}</dd></div>
        <div><dt>Last checked</dt><dd>${escapeHtml(formatReviewDate(workflow.reviewed))}</dd></div>
      </dl>
      <div class="workflow-outcome">
        <span>You end up with</span>
        <p>${escapeHtml(workflow.outcome)}</p>
      </div>
    </header>

    <section class="workflow-record-section" aria-labelledby="workflow-assumptions-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-assumptions-title">Before you start</h4>
        </div>
      </div>
      <ul class="workflow-limitations" aria-label="System requirements">${noteList(workflow.requirements)}</ul>
      <ul class="workflow-assumptions">
        ${workflow.assumptions.map((assumption) => `<li>${escapeHtml(assumption)}</li>`).join("")}
      </ul>
    </section>

    <section class="workflow-record-section" aria-labelledby="workflow-sequence-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-sequence-title">Steps and handoffs</h4>
        </div>
      </div>
      <ol class="workflow-sequence">${stages}</ol>
    </section>

    <section class="workflow-record-section" aria-labelledby="workflow-validation-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-validation-title">What to check</h4>
        </div>
      </div>
      <ol class="workflow-validation">${validation}</ol>
    </section>



    <section class="workflow-record-section" aria-labelledby="workflow-limitations-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-limitations-title">Keep in mind</h4>
        </div>
      </div>
      <ul class="workflow-limitations">${limitations}</ul>
    </section>

    ${alternatives ? `<section class="workflow-record-section" aria-labelledby="workflow-alternatives-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-alternatives-title">Other ways to do it</h4>
        </div>
      </div>
      <ul class="workflow-limitations workflow-alternatives">${alternatives}</ul>
    </section>` : ""}

    ${sampleData ? `<section class="workflow-record-section workflow-sample-section" aria-labelledby="workflow-sample-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-sample-title">Sample data</h4>
        </div>
      </div>
      <ul class="workflow-sample-list">${sampleData}</ul>
      ${run ? `<aside class="workflow-report">
        <h5>Sample run · ${escapeHtml(formatReviewDate(run.date))}</h5>
        <p>${escapeHtml(run.environment)}</p>
        <p><strong>${escapeHtml(run.result)}</strong></p>
        <p>${escapeHtml(run.scope)}</p>
        <a href="${REPOSITORY_URL}/blob/main/docs/reproduction.md" target="_blank" rel="noreferrer">Repeat the sample checks ${icon("external")}</a>
      </aside>` : ""}
    </section>` : ""}

    <p class="workflow-feedback"><a href="${REPOSITORY_URL}/issues/new?${escapeHtml(feedback.toString())}" target="_blank" rel="noreferrer">Report a result or correction ${icon("external")}</a> Share only public, non-sensitive details.</p>

    <section class="workflow-record-section source-ledger-section" aria-labelledby="workflow-sources-title">
      <div class="workflow-section-heading">
        <div>
          <h4 id="workflow-sources-title">Sources</h4>
        </div>
      </div>
      <ol class="workflow-source-ledger">${sources}</ol>
    </section>
  </div>`;
  drawFlow(elements.workflowDetail.querySelector("#workflow-map"), workflowGraph(workflow));
  attachAvatarFallbacks(elements.workflowDetail);
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))];
}

function collectEvidenceIds(value) {
  if (Array.isArray(value)) return value.flatMap(collectEvidenceIds);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => (
    (key === "evidence" || key === "usageReports") && Array.isArray(child) ? child : collectEvidenceIds(child)
  ));
}

function workflowOccurrencesForResource(resourceId) {
  return state.catalogue.workflows.flatMap((workflow) => (
    workflow.stages
      .map((stage, stageIndex) => ({ workflow, stage, stageIndex }))
      .filter((item) => item.stage.resourceId === resourceId)
  ));
}

function evidenceForResource(resourceId) {
  const occurrences = workflowOccurrencesForResource(resourceId);
  const edges = state.catalogue.compatibility.filter(
    (edge) => edge.fromResourceId === resourceId || edge.toResourceId === resourceId,
  );
  const sourceIds = uniqueValues([
    ...occurrences.flatMap(({ stage }) => collectEvidenceIds(stage)),
    ...edges.flatMap((edge) => edge.evidence),
  ]);
  return sourceIds.map((id) => indexes.workflowSources.get(id)).filter(Boolean);
}

function compareList(items, emptyText = "Not documented") {
  if (!items.length) return `<span class="undocumented-value">${escapeHtml(emptyText)}</span>`;
  return `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
}

function updateComparePicker() {
  const query = normalize(elements.compareSearch.value.trim());
  const available = state.catalogue.resources
    .filter((resource) => !state.compareIds.includes(resource.id) && normalize(resource.name).includes(query))
    .sort((left, right) => left.name.localeCompare(right.name));
  const atLimit = state.compareIds.length >= MAX_COMPARE_RESOURCES;

  elements.comparePicker.innerHTML = available.length
    ? available.map((resource) => `<option value="${escapeHtml(resource.id)}">${escapeHtml(resource.name)}, ${escapeHtml(displayTitle(resource.primarySection))}</option>`).join("")
    : '<option value="">No matching resources</option>';
  elements.compareSearch.disabled = atLimit;
  elements.comparePicker.disabled = atLimit || !available.length;
  elements.compareAdd.disabled = atLimit || !available.length;
}

function renderCompare() {
  state.compareIds = state.compareIds.filter((id) => indexes.resources.has(id)).slice(0, MAX_COMPARE_RESOURCES);
  const resources = state.compareIds.map((id) => indexes.resources.get(id));
  elements.compareSearch.value = "";
  updateComparePicker();
  elements.compareStatus.textContent = `${resources.length} of ${MAX_COMPARE_RESOURCES} selected`;

  elements.compareSelection.innerHTML = resources.map((resource) => `<span>
    ${escapeHtml(resource.name)}
    <button type="button" data-remove-compare="${escapeHtml(resource.id)}" aria-label="Remove ${escapeHtml(resource.name)} from comparison" title="Remove from comparison">
      ${icon("x")}
    </button>
  </span>`).join("");

  if (!resources.length) {
    elements.compareOutput.innerHTML = `<div class="empty-state">
      <span class="empty-index">00</span>
      <h3>Nothing selected</h3>
      <p>Pick up to ${MAX_COMPARE_RESOURCES} resources above, or try an example from a workflow.</p>
      <button type="button" data-load-example>Load example</button>
    </div>`;
    return;
  }

  const facts = resources.map((resource) => {
    const occurrences = workflowOccurrencesForResource(resource.id);
    const edges = state.catalogue.compatibility.filter(
      (edge) => edge.fromResourceId === resource.id || edge.toResourceId === resource.id,
    );
    const sources = evidenceForResource(resource.id);
    const evidenceClasses = Object.keys(state.catalogue.evidenceClasses).map((classId) => ({
      classId,
      count: sources.filter((source) => source.evidenceClass === classId).length,
    })).filter((item) => item.count > 0);
    return {
      resource,
      occurrences,
      inputs: uniqueValues(occurrences.flatMap(({ stage }) => stage.inputs)),
      outputs: uniqueValues(occurrences.flatMap(({ stage }) => stage.outputs)),
      edges,
      sources,
      evidenceClasses,
    };
  });

  const none = (text = "Not documented") => `<span class="undocumented-value">${escapeHtml(text)}</span>`;
  const onGithub = (fn) => ({ resource }) => {
    if (resource.github) return fn(resource.github);
    if (resource.host !== "github.com") return none("Outside GitHub");
    return none(resource.githubOwner ? "Repository data unavailable" : "GitHub profile or organisation");
  };
  const date = (value) => (value ? escapeHtml(formatReviewDate(value)) : none("None"));
  const rows = [
    {
      label: "Description",
      always: true,
      render: ({ resource }) => `<p>${escapeHtml(resource.description)}</p>`,
    },
    {
      label: "Listed under",
      always: true,
      render: ({ resource }) => compareList(resource.sections.map(displayTitle)),
    },
    {
      label: "Tags",
      always: true,
      render: ({ resource }) => compareList(resource.tags.map(tagLabel), "No tags"),
    },
    {
      label: "Licence",
      has: ({ resource }) => resource.github,
      render: onGithub((github) => (github.license && github.license !== "NOASSERTION"
        ? escapeHtml(github.license)
        : none(github.license ? "Unclassified, see repository" : "None detected"))),
    },
    {
      label: "Language",
      has: ({ resource }) => resource.github?.language,
      render: onGithub((github) => (github.language ? escapeHtml(github.language) : none("None detected"))),
    },
    {
      label: "Last push",
      has: ({ resource }) => resource.github?.pushed,
      render: onGithub((github) => date(github.pushed)),
    },
    {
      label: "Latest release",
      has: ({ resource }) => resource.github,
      render: onGithub((github) => (github.release
        ? `${escapeHtml(github.release.tag)}<small>${escapeHtml(formatReviewDate(github.release.date))}</small>`
        : none("No releases"))),
    },
    {
      label: "Stars",
      has: ({ resource }) => resource.github,
      render: onGithub((github) => escapeHtml(github.stars.toLocaleString("en-GB"))),
    },
    {
      label: "Archived",
      has: ({ resource }) => resource.github,
      render: onGithub((github) => (github.archived ? "Yes" : "No")),
    },
    {
      label: "Fork",
      has: ({ resource }) => resource.github?.fork,
      render: onGithub((github) => (github.fork ? "Yes" : "No")),
    },
    {
      label: "Used in workflows",
      workflow: true,
      has: ({ occurrences }) => occurrences.length,
      render: ({ occurrences }) => compareList(occurrences.map(({ workflow, stage }) => `${stage.title} (${workflow.title})`)),
    },
    {
      label: "Takes",
      workflow: true,
      has: ({ inputs }) => inputs.length,
      render: ({ inputs }) => compareList(inputs),
    },
    {
      label: "Produces",
      workflow: true,
      has: ({ outputs }) => outputs.length,
      render: ({ outputs }) => compareList(outputs),
    },
    {
      label: "Works with",
      workflow: true,
      has: ({ edges }) => edges.length,
      render: ({ resource, edges }) => edges.length ? `<ul>${edges.map((edge) => {
        const outgoing = edge.fromResourceId === resource.id;
        const peer = indexes.resources.get(outgoing ? edge.toResourceId : edge.fromResourceId);
        const manual = edge.relationshipType === "operator-mediated";
        const direction = manual ? "Manual transfer" : edge.evidenceType === "cross-source" ? "Shared format" : "Documented handoff";
        const summary = `${direction} ${outgoing ? "to" : "from"} ${peer.name} · ${edge.artifact}`;
        return `<li>${evidenceBadge(edge.evidenceType)} ${escapeHtml(summary)}
          <a href="?mode=compatibility#handoff-${escapeHtml(edge.id)}">${escapeHtml(edge.workflowTitle)}</a></li>`;
      }).join("")}</ul>` : none(),
    },
    {
      label: "Workflow sources",
      workflow: true,
      has: ({ sources }) => sources.length,
      render: ({ sources, evidenceClasses }) => (sources.length
        ? `<ul>${evidenceClasses.map(({ classId, count }) => `<li>${escapeHtml(state.catalogue.evidenceClasses[classId].label)}: ${count}</li>`).join("")}</ul>`
        : none()),
    },
  ];
  const shown = rows.filter((row) => row.always || facts.some((fact) => row.has(fact)));
  const anyWorkflow = shown.some((row) => row.workflow);
  const githubFetched = state.catalogue.meta.githubFetched;
  const notes = [
    githubFetched && shown.some((row) => row.label === "Licence")
      ? `Licence, language, pushes, releases, stars, and archive status come from GitHub, fetched ${escapeHtml(formatReviewDate(githubFetched))}.`
      : "",
    anyWorkflow
      ? ""
      : `None of these tools is in a workflow yet, so there are no documented inputs, outputs, or handoffs to compare. Tools that are: ${
        [...new Set(state.catalogue.workflows.flatMap((workflow) => workflow.resourceIds))]
          .map((id) => indexes.resources.get(id)?.name)
          .filter(Boolean)
          .sort((left, right) => left.localeCompare(right))
          .map(escapeHtml)
          .join(", ")}.`,
  ].filter(Boolean);

  elements.compareOutput.innerHTML = `<div class="comparison-scroll" tabindex="0" aria-label="Resource comparison table">
    <table class="comparison-table">
      <thead>
        <tr>
          <th scope="col"><span class="sr-only">Field</span></th>
          ${facts.map(({ resource }) => `<th scope="col">
            <div class="comparison-resource-heading">
              ${resourceMark(resource, "comparison-resource-mark")}
              <div>
                <strong>${escapeHtml(resource.name)}</strong>
                <span>${escapeHtml(resource.host)}</span>
              </div>
              <button type="button" data-open-resource="${escapeHtml(resource.id)}" aria-label="Inspect ${escapeHtml(resource.name)}" title="Open the catalogue record">
                ${icon("info")}
              </button>
            </div>
          </th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${shown.map((row) => `<tr${row.workflow ? ' class="comparison-workflow-row"' : ""}>
          <th scope="row">${escapeHtml(row.label)}</th>
          ${facts.map((fact) => `<td><strong class="mobile-compare-name" aria-hidden="true">${escapeHtml(fact.resource.name)}</strong>${row.render(fact)}</td>`).join("")}
        </tr>`).join("")}
      </tbody>
    </table>
  </div>
  ${notes.map((note) => `<p class="comparison-note">${note}</p>`).join("")}`;
  attachAvatarFallbacks(elements.compareOutput);
}

function mappedTools() {
  return new Set(state.catalogue.compatibility.flatMap((edge) => [edge.fromResourceId, edge.toResourceId]));
}

function filteredCompatibility() {
  const query = normalize(state.compatibilityQuery.trim());
  return state.catalogue.compatibility.filter((edge) => {
    if (state.compatibilityEvidence && edge.evidenceType !== state.compatibilityEvidence) return false;
    if (state.compatibilityTool
      && edge.fromResourceId !== state.compatibilityTool
      && edge.toResourceId !== state.compatibilityTool) return false;
    if (!query) return true;
    const producer = indexes.resources.get(edge.fromResourceId);
    const consumer = indexes.resources.get(edge.toResourceId);
    return normalize([
      producer?.name,
      consumer?.name,
      edge.artifact,
      edge.label,
      edge.method,
      edge.relationshipType,
      edge.workflowTitle,
    ].filter(Boolean).join(" ")).includes(query);
  });
}

function compatibilityGraph(shownEdges) {
  const shown = new Set(shownEdges.map((edge) => edge.id));
  const filtering = shown.size !== state.catalogue.compatibility.length;
  const nodes = new Map();
  const links = new Map();
  for (const edge of state.catalogue.compatibility) {
    const producer = indexes.resources.get(edge.fromResourceId);
    const consumer = indexes.resources.get(edge.toResourceId);
    if (!producer || !consumer) continue;
    for (const resource of [producer, consumer]) {
      if (!nodes.has(resource.id)) nodes.set(resource.id, { resource, shown: false, count: 0 });
      nodes.get(resource.id).count += 1;
      if (shown.has(edge.id)) nodes.get(resource.id).shown = true;
    }
    // Two workflows can document the same pair; draw it once.
    const key = `${producer.id} ${consumer.id}`;
    if (!links.has(key)) links.set(key, { from: producer.id, to: consumer.id, labels: [], titles: [], documented: false, shown: false });
    const link = links.get(key);
    if (!link.labels.includes(edge.mapLabel)) link.labels.push(edge.mapLabel);
    link.titles.push(`${edge.artifact} (${state.catalogue.evidenceTypes[edge.evidenceType]?.label || edge.evidenceType})`);
    link.documented ||= edge.evidenceType === "direct";
    link.shown ||= shown.has(edge.id);
  }

  return {
    nodes: [...nodes.values()].map(({ resource, shown: active, count }) => ({
      id: resource.id,
      label: resource.name,
      href: `?mode=compatibility&ct=${encodeURIComponent(resource.id)}`,
      data: { mapTool: resource.id },
      ariaLabel: state.compatibilityTool === resource.id
        ? `${resource.name}, selected. Show all handoffs`
        : `Show the ${count} ${count === 1 ? "handoff" : "handoffs"} for ${resource.name}`,
      title: state.compatibilityTool === resource.id ? "Show all handoffs" : `Show only ${resource.name}`,
      selected: state.compatibilityTool === resource.id,
      dim: filtering && !active,
    })),
    edges: [...links.values()].map((link) => ({
      from: link.from,
      to: link.to,
      label: link.labels.join(" / "),
      dashed: !link.documented,
      title: `${indexes.resources.get(link.from).name} to ${indexes.resources.get(link.to).name}: ${link.titles.join("; ")}`,
      dim: filtering && !link.shown,
    })),
  };
}

function renderCompatibilityToolFilter() {
  const tools = [...mappedTools()]
    .map((id) => indexes.resources.get(id))
    .filter(Boolean)
    .sort((left, right) => left.name.localeCompare(right.name));
  elements.compatibilityToolFilter.innerHTML = [
    '<option value="">All tools</option>',
    ...tools.map((resource) => `<option value="${escapeHtml(resource.id)}">${escapeHtml(resource.name)}</option>`),
  ].join("");
  elements.compatibilityToolFilter.value = state.compatibilityTool;
}

function renderCompatibility() {
  const edges = filteredCompatibility();
  if (elements.compatibilitySearch.value.trim() !== state.compatibilityQuery) {
    elements.compatibilitySearch.value = state.compatibilityQuery;
  }
  elements.compatibilityEvidenceFilter.value = state.compatibilityEvidence;
  renderCompatibilityToolFilter();
  elements.compatibilityStatus.textContent = `${edges.length} of ${state.catalogue.compatibility.length} ${edges.length === 1 ? "handoff" : "handoffs"}`;
  drawFlow(elements.compatibilityMap, compatibilityGraph(edges));
  elements.compatibilityMapCaption.innerHTML = `${flowLegend(state.catalogue.compatibility.map((edge) => edge.evidenceType))}
    <span class="flow-caption-hint">${state.compatibilityTool
      ? `Showing ${escapeHtml(indexes.resources.get(state.compatibilityTool)?.name || "")}. <button type="button" data-map-tool="">Show all</button>`
      : "Pick a tool to see only its handoffs."}</span>`;
  if (!edges.length) {
    elements.compatibilityList.innerHTML = `<div class="empty-state">
      <span class="empty-index">00</span>
      <h3>Nothing matches</h3>
      <p>Change the search or the evidence filter.</p>
    </div>`;
    return;
  }

  elements.compatibilityList.innerHTML = edges.map((edge, index) => {
    const producer = indexes.resources.get(edge.fromResourceId);
    const consumer = indexes.resources.get(edge.toResourceId);
    if (!producer || !consumer) return "";
    return `<article class="compatibility-record" tabindex="-1" id="handoff-${escapeHtml(edge.id)}">
      <div class="compatibility-record-index">${index + 1}</div>
      <div class="compatibility-endpoint">
        <span>From</span>
        <button type="button" data-open-resource="${escapeHtml(producer.id)}">${escapeHtml(producer.name)} ${icon("arrow-right")}</button>
        <small>${escapeHtml(displayTitle(producer.primarySection))}</small>
      </div>
      <div class="compatibility-artifact">
        ${evidenceBadge(edge.evidenceType)}
        <span>${escapeHtml(edge.method)}</span>
        <h3>${escapeHtml(edge.artifact)}</h3>
        <p>${escapeHtml(edge.explanation)}</p>
        <dl>
          <div><dt>Workflow</dt><dd><button type="button" data-open-workflow="${escapeHtml(edge.workflowId)}">${escapeHtml(edge.workflowTitle)}</button></dd></div>
        </dl>
        ${evidenceLinks(edge.evidence)}
      </div>
      <div class="compatibility-endpoint compatibility-consumer">
        <span>To</span>
        <button type="button" data-open-resource="${escapeHtml(consumer.id)}">${escapeHtml(consumer.name)} ${icon("arrow-right")}</button>
        <small>${escapeHtml(displayTitle(consumer.primarySection))}</small>
      </div>
    </article>`;
  }).join("");
}

function workflowsForSource(sourceId) {
  return state.catalogue.workflows.filter((workflow) => workflow.sourceIds.includes(sourceId));
}

function renderEvidence() {
  const classes = Object.entries(state.catalogue.evidenceClasses);
  const sources = state.catalogue.workflowSources;
  const usageCount = sources.filter((source) => source.evidenceClass === "usage-report").length;
  const claimCount = sources.reduce((count, source) => count + source.supports.length, 0);

  elements.evidenceMetrics.innerHTML = `
    <div><strong>${sources.length}</strong><span>sources checked</span></div>
    <div><strong>${claimCount}</strong><span>claims they back</span></div>
    <div><strong>${state.catalogue.meta.evidencedResourceCount}</strong><span>tools covered</span></div>
    <div data-metric-state="${usageCount ? "present" : "absent"}"><strong>${usageCount}</strong><span>real-world use reports</span></div>`;

  elements.evidenceClassIndex.innerHTML = classes.map(([classId, definition], index) => {
    const classSources = sources.filter((source) => source.evidenceClass === classId);
    return `<section data-evidence-class="${escapeHtml(classId)}">
      <span>${index + 1}</span>
      <div>
        <h3>${escapeHtml(definition.label)}</h3>
        <p>${escapeHtml(definition.description)}</p>
      </div>
      <strong>${classSources.length} ${classSources.length === 1 ? "source" : "sources"}</strong>
    </section>`;
  }).join("");

  elements.evidenceClassFilter.innerHTML = [
    '<option value="">All</option>',
    ...classes.map(([classId, definition]) => `<option value="${escapeHtml(classId)}">${escapeHtml(definition.label)}</option>`),
  ].join("");
  elements.evidenceClassFilter.value = state.evidenceClass;

  const filtered = sources.filter((source) => !state.evidenceClass || source.evidenceClass === state.evidenceClass);
  elements.evidenceStatus.textContent = `${filtered.length} of ${sources.length} sources`;
  if (!filtered.length) {
    elements.evidenceSourceList.innerHTML = `<div class="empty-state">
      <h3>No sources in this category yet</h3>
      <p>${escapeHtml(state.catalogue.evidenceClasses[state.evidenceClass]?.description || "Try another category.")}</p>
      <button type="button" data-reset-evidence>Show all sources</button>
    </div>`;
    return;
  }
  elements.evidenceSourceList.innerHTML = filtered.map((source, index) => {
    const workflows = workflowsForSource(source.id);
    return `<article class="evidence-source-record">
      <div class="evidence-source-number">${index + 1}</div>
      <header>
        <div>
          <span>${escapeHtml(source.publisher)} · checked ${escapeHtml(formatReviewDate(source.accessed))}</span>
          <h3><a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)} ${icon("external")}</a></h3>
        </div>
        <div class="evidence-source-badges">
          ${evidenceClassBadge(source.evidenceClass)}
        </div>
      </header>
      <div class="evidence-source-body">
        <div>
          ${reportContext(source)}
          <strong>What it supports</strong>
          <ul>${source.supports.map((claim) => `<li>${escapeHtml(claim)}</li>`).join("")}</ul>
        </div>
        <div>
          <strong>Used in</strong>
          ${workflows.length ? `<div class="evidence-workflow-links">${workflows.map((workflow) => `<button type="button" data-open-workflow="${escapeHtml(workflow.id)}">${escapeHtml(workflow.title)} ${icon("arrow-right")}</button>`).join("")}</div>` : '<span class="undocumented-value">Not yet used</span>'}
        </div>
      </div>
    </article>`;
  }).join("");
}

function renderMode() {
  elements.modeSections.forEach((section) => {
    section.hidden = section.dataset.modeSection !== state.mode;
  });
  elements.appModeLinks.forEach((link) => {
    if (link.dataset.appMode === state.mode) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  elements.mobileMode.value = state.mode;
  const titles = {
    catalogue: "Awesome Defence | Open-source defence tools",
    workflows: "Workflows | Awesome Defence",
    compare: "Compare | Awesome Defence",
    compatibility: "Compatibility | Awesome Defence",
    evidence: "Evidence | Awesome Defence",
  };
  document.title = titles[state.mode];

  if (state.mode === "workflows") {
    renderWorkflowIndex();
    renderWorkflow();
  } else if (state.mode === "compare") renderCompare();
  else if (state.mode === "compatibility") renderCompatibility();
  else if (state.mode === "evidence") renderEvidence();
}

function resourceCard(resource, index = 0, animate = true) {
  const additionalSections = Math.max(0, resource.sections.length - 1);
  const sectionSuffix = additionalSections
    ? `<span class="domain-overflow" title="${escapeHtml(resource.sections.slice(1).join(", "))}">+${additionalSections}</span>`
    : "";
  const featured = resource.featured
    ? `<span class="field-pick">${icon("star")} Start here</span>`
    : "";
  const primarySection = indexes.sections.has(resource.primarySection)
    ? `<button type="button" data-filter-section="${escapeHtml(resource.primarySection)}">${escapeHtml(displayTitle(resource.primarySection))}</button>`
    : `<span class="start-here-context">${escapeHtml(displayTitle(resource.primarySection))}</span>`;
  const saved = state.saved.has(resource.id);
  const transitionCard = index < 9;

  return `<article class="resource-card${animate ? " resource-card-enter" : ""}" data-resource-id="${escapeHtml(resource.id)}" data-tone="${toneFor(resource)}" data-transition-card="${transitionCard}" style="--card-index: ${Math.min(index, 10)}; --card-transition-name: resource-${escapeHtml(resource.id)}">
    ${resourceMark(resource)}
    <div class="resource-body">
      <div class="resource-heading">
        <div class="resource-context">
          ${primarySection}
          ${sectionSuffix}
          <span class="host-label">${escapeHtml(resource.host)}</span>
        </div>
        <h3>
          <a href="${escapeHtml(resource.url)}" target="_blank" rel="noreferrer" aria-label="Open ${escapeHtml(resource.name)} project">
            ${escapeHtml(resource.name)}
            ${icon("external")}
          </a>
        </h3>
      </div>
      <p class="resource-description">${escapeHtml(resource.description)}</p>
      <div class="resource-meta">
        <div class="resource-tags">
          ${resource.tags.map(
            (tag) => `<button type="button" data-filter-tag="${escapeHtml(tag)}" data-tag-style="${escapeHtml(tag)}">${escapeHtml(tagLabel(tag))}</button>`,
          ).join("")}
        </div>
        ${featured}
      </div>
    </div>
    <div class="resource-card-actions">
      <button
        class="card-icon-button save-resource-button"
        type="button"
        data-save-resource="${escapeHtml(resource.id)}"
        aria-label="${saved ? "Remove" : "Save"} ${escapeHtml(resource.name)} ${saved ? "from" : "to"} shortlist"
        aria-pressed="${saved}"
        title="${saved ? "Remove from shortlist" : "Save to shortlist"}"
      >${icon("bookmark")} <span data-save-label>${saved ? "Remove" : "Save"}</span></button>
      <button class="details-button" type="button" data-open-resource="${escapeHtml(resource.id)}" aria-label="Details for ${escapeHtml(resource.name)}">
        Details ${icon("arrow-right")}
      </button>
    </div>
  </article>`;
}

function renderActiveFilters() {
  const filters = [];
  if (state.query) filters.push({ type: "query", label: `Search: ${state.query}` });
  if (state.group) filters.push({ type: "group", label: displayTitle(indexes.groups.get(state.group).shortTitle) });
  if (state.section) filters.push({ type: "section", label: displayTitle(state.section) });
  for (const tag of state.tags) filters.push({ type: "tag", value: tag, label: tagLabel(tag) });
  if (state.featured) filters.push({ type: "featured", label: "Start here" });
  if (state.savedOnly) filters.push({ type: "saved", label: "Saved" });

  for (const [type, label] of Object.entries(state.facts)) {
    if (label) filters.push({ type, label: `${type === "license" ? "Licence" : type.charAt(0).toUpperCase() + type.slice(1)} · ${label}` });
  }
  elements.activeFilterRow.hidden = filters.length === 0;
  elements.activeFilters.innerHTML = filters
    .map(
      (filter) => `<button type="button" data-remove="${filter.type}" ${filter.value ? `data-value="${escapeHtml(filter.value)}"` : ""}>
        <span>${escapeHtml(filter.label)}</span>${icon("x")}
      </button>`,
    )
    .join("");
}

function attachAvatarFallbacks(root = document) {
  root.querySelectorAll("img[data-avatar]").forEach((avatar) => {
    avatar.addEventListener("error", () => avatar.remove(), { once: true });
  });
}

function updateNavigationState() {
  elements.domainNav.querySelectorAll("[data-section]").forEach((button) => {
    button.setAttribute("aria-pressed", String(!state.group && button.dataset.section === state.section));
  });
  elements.domainNav.querySelectorAll("[data-filter-group]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.filterGroup === state.group));
  });
  elements.domainNav.querySelectorAll("[data-group-container]").forEach((container) => {
    const containsSection = state.section
      && indexes.sections.get(state.section)?.groupId === container.dataset.groupContainer;
    container.classList.toggle("contains-active", Boolean(containsSection));
  });
}

function updateShortlistSummary() {
  const count = state.saved.size;
  elements.shortlistCount.textContent = count.toLocaleString();
  elements.savedFilterCount.textContent = count.toLocaleString();
  elements.savedOnly.checked = state.savedOnly;
  elements.shortlistOpen.setAttribute("aria-label", `Open shortlist, ${resultLabel(count)} saved`);
  elements.shortlistOpen.classList.toggle("has-saved", count > 0);
}

function renderResults({ animateCards = true } = {}) {
  const workflows = matchingWorkflows();
  const resources = filteredResources(workflows);
  const ids = new Set(resources.map((resource) => resource.id));
  const shownWorkflows = workflows.filter((workflow) => workflow.resourceIds.some((id) => ids.has(id)));
  workflowResults.hidden = !shownWorkflows.length;
  workflowResults.innerHTML = shownWorkflows.length ? `<h3>Matching workflows</h3>
    ${shownWorkflows.map((workflow) => `<a href="?mode=workflows&amp;workflow=${encodeURIComponent(workflow.id)}">${escapeHtml(workflow.title)} ${icon("arrow-right")}</a>`).join("")}
    <p>Open a workflow for its steps, inputs and sources.</p>` : "";
  for (const select of factFilters) select.value = state.facts[select.dataset.fact] || "";
  const shown = resources.slice(0, state.visible);
  const remaining = resources.length - shown.length;

  elements.resultCount.textContent = resultLabel(resources.length);
  // Preserve spaces and the caret while someone pauses mid-query.
  if (!state.query || elements.search.value.trim() !== state.query) elements.search.value = state.query;
  elements.searchClear.hidden = !state.query;
  const selectedGroup = indexes.sections.get(state.section)?.groupId || state.group;
  elements.mobileGroup.value = selectedGroup;
  renderMobileDomains(selectedGroup);
  elements.mobileDomain.value = state.section;
  elements.featuredOnly.checked = state.featured;
  elements.sortOrder.options[0].textContent = state.query ? "Relevance" : "Curated";
  elements.sortOrder.value = state.sort;
  elements.grid.dataset.view = state.view;
  elements.gridView.setAttribute("aria-pressed", String(state.view === "grid"));
  elements.listView.setAttribute("aria-pressed", String(state.view === "list"));
  elements.grid.setAttribute("aria-busy", "false");

  updateNavigationState();
  updateShortlistSummary();
  elements.tagFilters.querySelectorAll("[data-tag]").forEach((button) => {
    button.setAttribute("aria-pressed", String(state.tags.has(button.dataset.tag)));
  });

  if (shown.length) {
    elements.grid.innerHTML = shown.map((resource, index) => resourceCard(resource, index, animateCards)).join("");
    attachAvatarFallbacks(elements.grid);
  } else {
    const emptyTitle = state.savedOnly && state.saved.size === 0
      ? "Your shortlist is empty."
      : "Nothing matches.";
    const emptyCopy = state.savedOnly && state.saved.size === 0
      ? "Save entries from the catalogue to build a list."
      : "Change the search or remove a filter.";
    elements.grid.innerHTML = `<div class="empty-state">
      <span class="empty-index">00</span>
      <h3>${emptyTitle}</h3>
      <p>${emptyCopy}</p>
      <button type="button" data-clear-empty>Clear filters</button>
    </div>`;
  }

  elements.loadMoreRow.hidden = remaining <= 0;
  elements.shownCount.textContent = remaining > 0
    ? `Showing ${shown.length.toLocaleString()} of ${resources.length.toLocaleString()}`
    : "";
  renderActiveFilters();
}

function render({ animate = true, animateCards, historyMode = "replace", transitionType = "catalogue", afterRender } = {}) {
  const useViewTransition = animate && canUseViewTransition();
  const shouldAnimateCards = animateCards ?? !useViewTransition;
  const update = () => {
    renderMode();
    if (state.mode === "catalogue") renderResults({ animateCards: shouldAnimateCards });
    else updateShortlistSummary();
    writeUrlState(historyMode);
    afterRender?.();
  };
  if (useViewTransition) updateWithTransition(update, transitionType);
  else update();
}

function resetVisible() {
  state.visible = PAGE_SIZE;
  const results = document.querySelector("#catalogue");
  const band = document.querySelector(".search-band");
  if (!results.hidden && results.getBoundingClientRect().top < band.getBoundingClientRect().bottom - 1) {
    results.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

function clearFilters() {
  state.query = "";
  state.group = "";
  state.section = "";
  state.tags.clear();
  state.facts = {};
  state.featured = false;
  state.savedOnly = false;
  resetVisible();
  render();
}

function setGroup(group) {
  state.group = group;
  state.section = "";
  resetVisible();
  render();
}

function setSection(section) {
  state.section = section;
  state.group = "";
  resetVisible();
  render();
}

function toggleTag(tag) {
  if (state.tags.has(tag)) state.tags.delete(tag);
  else state.tags.add(tag);
  resetVisible();
  render();
}

function showToast(message) {
  clearTimeout(toastTimer);
  const toastHost = elements.resourceDialog.open
    ? elements.resourceDialog
    : elements.shortlistDialog.open
      ? elements.shortlistDialog
      : document.body;
  toastHost.append(elements.statusToast);
  elements.statusToast.textContent = message;
  elements.statusToast.classList.add("is-visible");
  toastTimer = setTimeout(() => elements.statusToast.classList.remove("is-visible"), 2200);
}

function syncSavedButtons() {
  document.querySelectorAll("[data-save-resource]").forEach((button) => {
    const resource = indexes.resources.get(button.dataset.saveResource);
    if (!resource) return;
    const saved = state.saved.has(resource.id);
    button.setAttribute("aria-pressed", String(saved));
    button.setAttribute("aria-label", `${saved ? "Remove" : "Save"} ${resource.name} ${saved ? "from" : "to"} shortlist`);
    button.title = saved ? "Remove from shortlist" : "Save to shortlist";
    const label = button.querySelector("[data-save-label]");
    if (label) label.textContent = saved ? "Remove" : "Save";
  });
}

function toggleSaved(resourceId) {
  const resource = indexes.resources.get(resourceId);
  if (!resource) return;
  const removing = state.saved.has(resourceId);
  if (removing) state.saved.delete(resourceId);
  else state.saved.add(resourceId);
  const persisted = persistSavedIds();
  updateShortlistSummary();

  syncSavedButtons();
  if (state.savedOnly) render();
  if (elements.shortlistDialog.open) renderShortlist();
  showToast(persisted
    ? `${resource.name} ${removing ? "removed from" : "saved to"} shortlist`
    : "Shortlist changed for this tab only. Download a copy before leaving.");
}

function toggleCompared(resourceId) {
  const resource = indexes.resources.get(resourceId);
  if (!resource) return;
  const existingIndex = state.compareIds.indexOf(resourceId);
  if (existingIndex >= 0) {
    state.compareIds.splice(existingIndex, 1);
    showToast(`${resource.name} removed from comparison`);
  } else if (state.compareIds.length < MAX_COMPARE_RESOURCES) {
    state.compareIds.push(resourceId);
    showToast(`${resource.name} added to comparison`);
  } else {
    showToast(`Comparison is limited to ${MAX_COMPARE_RESOURCES} resources`);
    return;
  }
  if (state.mode === "compare") {
    renderCompare();
    writeUrlState();
  }
  if (elements.resourceDialog.open) {
    renderResourceDialog(resource);
    elements.resourceDialog.querySelector(".compare-resource-button")?.focus({ preventScroll: true });
  }
}

function relatedResources(resource) {
  return state.catalogue.resources
    .filter((candidate) => candidate.id !== resource.id)
    .map((candidate) => {
      const sharedSections = candidate.sections.filter((section) => resource.sections.includes(section));
      const sharedGroups = candidate.groups.filter((group) => resource.groups.includes(group));
      const sharedTags = candidate.tags.filter((tag) => resource.tags.includes(tag));
      const score = sharedSections.length * 9 + sharedGroups.length * 3 + sharedTags.length * 2 + Number(candidate.featured);
      const reason = sharedSections[0]
        || (sharedGroups[0] && indexes.groups.get(sharedGroups[0]).shortTitle)
        || sharedTags[0]
        || "Catalogue neighbour";
      return { candidate, reason, score };
    })
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.candidate.order - right.candidate.order)
    .slice(0, 4);
}

function workflowsForResource(resourceId) {
  return state.catalogue.workflows.flatMap((workflow) => {
    const stageIndex = workflow.stages.findIndex((stage) => stage.resourceId === resourceId);
    return stageIndex >= 0 ? [{ workflow, stage: workflow.stages[stageIndex], stageIndex }] : [];
  });
}

function renderResourceDialog(resource) {
  const saved = state.saved.has(resource.id);
  const compared = state.compareIds.includes(resource.id);
  const compareFull = state.compareIds.length >= MAX_COMPARE_RESOURCES && !compared;
  const groups = resource.groups.map((id) => indexes.groups.get(id)).filter(Boolean);
  const relatedItems = relatedResources(resource);
  const workflowItems = workflowsForResource(resource.id);
  const appearances = resource.appearances.map((appearance) => `<li>
    <a href="${REPOSITORY_URL}/blob/main/README.md#L${appearance.sourceLine}" target="_blank" rel="noreferrer">
      <span>${escapeHtml(displayTitle(appearance.section))}</span>
      <small>README L${appearance.sourceLine} ${icon("external")}</small>
    </a>
  </li>`).join("");
  const related = relatedItems.map(({ candidate, reason }) => `<button type="button" class="related-resource" data-open-resource="${escapeHtml(candidate.id)}">
    <span>
      <strong>${escapeHtml(candidate.name)}</strong>
      <small>${escapeHtml(displayTitle(reason))}</small>
    </span>
    ${icon("arrow-right")}
  </button>`).join("");
  const workflowLinks = workflowItems.map(({ workflow, stage, stageIndex }) => `<button type="button" class="related-resource workflow-reference" data-open-workflow="${escapeHtml(workflow.id)}">
    <span>
      <strong>${escapeHtml(workflow.title)}</strong>
      <small>Stage ${stageIndex + 1}: ${escapeHtml(stage.title)}</small>
    </span>
    ${icon("arrow-right")}
  </button>`).join("");

  elements.resourceDialogContent.innerHTML = `<div class="resource-record" data-tone="${toneFor(resource)}">
    <section class="record-intro">
      <div class="record-identity">
        ${resourceMark(resource, "record-mark")}
        <div>
          <p>${escapeHtml(resource.host)}</p>
          <h2 id="resource-dialog-title">${escapeHtml(resource.name)}</h2>
        </div>
      </div>
      <p class="record-description">${escapeHtml(resource.description)}</p>
      ${(resource.companions ?? []).map((link) => `
        <p><a class="secondary-action" href="${escapeHtml(link.url)}" target="_blank" rel="noreferrer">
          ${escapeHtml(link.name)} ${icon("external")}
        </a></p>
      `).join("")}
      <div class="record-actions">
        <a class="primary-action" href="${escapeHtml(resource.url)}" target="_blank" rel="noreferrer">
          Open project ${icon("external")}
        </a>
        <button class="secondary-action save-resource-button" type="button" data-save-resource="${escapeHtml(resource.id)}" aria-pressed="${saved}">
          ${icon("bookmark")} <span data-save-label>${saved ? "Remove" : "Save"}</span>
        </button>
        <button class="secondary-action compare-resource-button" type="button" data-compare-resource="${escapeHtml(resource.id)}" aria-pressed="${compared}" ${compareFull ? "disabled" : ""}>
          ${icon("columns")} <span>${compared ? "Compared" : compareFull ? "Compare full" : "Compare"}</span>
        </button>
        <button class="icon-action" type="button" data-copy-resource-link aria-label="Copy link to this resource" title="Copy resource link">
          ${icon("copy")}
        </button>
      </div>
    </section>

    <dl class="record-facts">
      <div><dt>Capability</dt><dd>${groups.map((group) => escapeHtml(displayTitle(group.shortTitle))).join(", ") || "Cross-domain"}</dd></div>
      <div><dt>Domains</dt><dd>${resource.sections.length.toLocaleString()}</dd></div>
      <div><dt>Listings</dt><dd>${resource.duplicateCount.toLocaleString()}</dd></div>
      <div><dt>Host</dt><dd>${escapeHtml(resource.host)}</dd></div>
    </dl>

    <section class="record-section" aria-labelledby="record-domains-title">
      <div class="record-section-heading">
        <h3 id="record-domains-title">Listed under</h3>
        <span>${resource.sections.length.toLocaleString()}</span>
      </div>
      <div class="record-chips">
        ${resource.sections.map((section) => indexes.sections.has(section)
          ? `<button type="button" data-detail-section="${escapeHtml(section)}">${escapeHtml(displayTitle(section))}</button>`
          : `<span>${escapeHtml(displayTitle(section))}</span>`).join("")}
      </div>
      <div class="record-tags">
        ${resource.tags.map((tag) => `<button type="button" data-detail-tag="${escapeHtml(tag)}" data-tag-style="${escapeHtml(tag)}">${escapeHtml(tagLabel(tag))}</button>`).join("")}
      </div>
    </section>

    <section class="record-section" aria-labelledby="record-trail-title">
      <div class="record-section-heading">
        <h3 id="record-trail-title">In the README</h3>
        <span>${resource.appearances.length.toLocaleString()}</span>
      </div>
      <ul class="appearance-list">${appearances}</ul>
    </section>

    ${workflowItems.length ? `<section class="record-section" aria-labelledby="record-workflows-title">
      <div class="record-section-heading">
        <h3 id="record-workflows-title">Used in workflows</h3>
        <span>${workflowItems.length.toLocaleString()}</span>
      </div>
      <div class="related-list">${workflowLinks}</div>
    </section>` : ""}

    <section class="record-section" aria-labelledby="related-title">
      <div class="record-section-heading">
        <h3 id="related-title">Related</h3>
        <span>${relatedItems.length.toLocaleString()}</span>
      </div>
      <div class="related-list">${related}</div>
    </section>
  </div>`;
  attachAvatarFallbacks(elements.resourceDialogContent);
  syncSavedButtons();
}

let dialogOrigin;

function openResource(resourceId) {
  const resource = indexes.resources.get(resourceId);
  if (!resource) return;
  const replacing = Boolean(state.resourceId);
  if (!replacing) {
    dialogOrigin = { id: resourceId, mode: state.mode, scroll: window.scrollY };
  }
  if (elements.shortlistDialog.open) elements.shortlistDialog.close();
  if (elements.aboutDialog.open) elements.aboutDialog.close();
  state.resourceId = resourceId;
  renderResourceDialog(resource);
  if (!elements.resourceDialog.open) elements.resourceDialog.showModal();
  writeUrlState(replacing ? "replace" : "push");
  elements.resourceDialogContent.scrollTop = 0;
}

function closeResource(useHistory = true) {
  const returnThroughHistory = useHistory && history.state?.resourceDialog === true;
  state.resourceId = "";
  if (elements.resourceDialog.open) elements.resourceDialog.close();
  if (returnThroughHistory) history.back();
  else {
    dialogOrigin = null;
    writeUrlState();
  }
}

function syncResourceDialog() {
  if (state.resourceId) {
    if (history.state?.resourceDialog && !dialogOrigin) {
      dialogOrigin = { id: state.resourceId, mode: state.mode, scroll: window.scrollY };
    }
    const resource = indexes.resources.get(state.resourceId);
    if (!resource) return;
    renderResourceDialog(resource);
    if (!elements.resourceDialog.open) elements.resourceDialog.showModal();
  } else if (elements.resourceDialog.open) {
    elements.resourceDialog.close();
  }
}

function leaveResourceForFilter(updateFilter) {
  dialogOrigin = null;
  state.resourceId = "";
  state.mode = "catalogue";
  if (elements.resourceDialog.open) elements.resourceDialog.close();
  updateFilter();
  resetVisible();
  render();
  document.querySelector("#catalogue").scrollIntoView({ block: "start" });
}

function modeTarget(mode) {
  return document.querySelector(mode === "catalogue" ? "#catalogue" : `#${mode}`);
}

function scrollToMode(mode) {
  if (mode === "catalogue") window.scrollTo({ top: 0 });
  else modeTarget(mode)?.scrollIntoView({ block: "start" });
}

function focusWorkflow() {
  elements.workflowDetail.focus({ preventScroll: true });
  elements.workflowDetail.scrollIntoView({ block: "start", behavior: "instant" });
}

function setAppMode(mode, { historyMode = "push", afterRender = () => scrollToMode(mode) } = {}) {
  if (!APP_MODES.has(mode)) return;
  state.mode = mode;
  dialogOrigin = null;
  state.resourceId = "";
  if (elements.resourceDialog.open) elements.resourceDialog.close();
  render({ historyMode, transitionType: "mode", afterRender });
}

function openWorkflowRecord(workflowId, historyMode = "push") {
  if (!indexes.workflows.has(workflowId)) return;
  state.workflowId = workflowId;
  setAppMode("workflows", { historyMode, afterRender: focusWorkflow });
}

function bindModeEvents() {
  elements.appModeLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const mode = link.dataset.appMode;
      if (mode === state.mode) {
        scrollToMode(mode);
        return;
      }
      setAppMode(mode);
    });
  });

  elements.mobileMode.addEventListener("change", (event) => {
    if (event.target.value === state.mode) return;
    setAppMode(event.target.value);
  });

  elements.workflowIndex.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-workflow]");
    if (!button || !indexes.workflows.has(button.dataset.workflow)) return;
    state.workflowId = button.dataset.workflow;
    updateWithTransition(() => {
      renderWorkflowIndex();
      renderWorkflow();
      writeUrlState("push");
      focusWorkflow();
    }, "mode");
  });

  elements.workflowDetail.addEventListener("click", (event) => {
    const details = event.target.closest("button[data-open-resource]");
    const jump = event.target.closest("[data-flow-target]");
    if (details) openResource(details.dataset.openResource);
    else if (jump) {
      event.preventDefault();
      const target = document.getElementById(jump.dataset.flowTarget);
      if (!target) return;
      target.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
      target.focus({ preventScroll: true });
    }
  });
}

function bindOperationalEvents() {
  elements.compareSearch.addEventListener("input", updateComparePicker);
  elements.compareAdd.addEventListener("click", () => {
    const resourceId = elements.comparePicker.value;
    if (resourceId && !state.compareIds.includes(resourceId)) toggleCompared(resourceId);
  });

  const handleCompareClick = (event) => {
    if (event.target.closest("[data-load-example]")) {
      state.compareIds = defaultCompareIds();
      renderCompare();
      writeUrlState();
      elements.comparePicker.focus();
      return;
    }
    const remove = event.target.closest("button[data-remove-compare]");
    const details = event.target.closest("button[data-open-resource]");
    if (remove) toggleCompared(remove.dataset.removeCompare);
    else if (details) openResource(details.dataset.openResource);
  };
  elements.compareSelection.addEventListener("click", handleCompareClick);
  elements.compareOutput.addEventListener("click", handleCompareClick);

  let compatibilityTimer;
  elements.compatibilitySearch.addEventListener("input", (event) => {
    clearTimeout(compatibilityTimer);
    compatibilityTimer = setTimeout(() => {
      state.compatibilityQuery = event.target.value.trim();
      renderCompatibility();
      writeUrlState();
    }, 80);
  });
  elements.compatibilityEvidenceFilter.addEventListener("change", (event) => {
    state.compatibilityEvidence = event.target.value;
    renderCompatibility();
    writeUrlState();
  });
  elements.compatibilityToolFilter.addEventListener("change", (event) => {
    state.compatibilityTool = event.target.value;
    renderCompatibility();
    writeUrlState();
  });
  const selectMappedTool = (event) => {
    const tool = event.target.closest("[data-map-tool]");
    if (!tool) return;
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const resourceId = tool.dataset.mapTool;
    const hadFocus = tool.contains(document.activeElement) || tool === document.activeElement;
    state.compatibilityTool = resourceId && state.compatibilityTool !== resourceId ? resourceId : "";
    renderCompatibility();
    writeUrlState();
    if (hadFocus) {
      const again = resourceId
        ? elements.compatibilityMap.querySelector(`[data-map-tool="${CSS.escape(resourceId)}"]`)
        : elements.compatibilityToolFilter;
      again?.focus({ preventScroll: true });
    }
  };
  elements.compatibilityMap.addEventListener("click", selectMappedTool);
  elements.compatibilityMapCaption.addEventListener("click", selectMappedTool);
  elements.compatibilityList.addEventListener("click", (event) => {
    const details = event.target.closest("button[data-open-resource]");
    const workflow = event.target.closest("button[data-open-workflow]");
    if (details) openResource(details.dataset.openResource);
    else if (workflow) openWorkflowRecord(workflow.dataset.openWorkflow);
  });

  elements.evidenceClassFilter.addEventListener("change", (event) => {
    state.evidenceClass = event.target.value;
    renderEvidence();
    writeUrlState();
  });
  elements.evidenceSourceList.addEventListener("click", (event) => {
    if (event.target.closest("[data-reset-evidence]")) {
      state.evidenceClass = "";
      renderEvidence();
      writeUrlState();
      elements.evidenceClassFilter.focus();
      return;
    }
    const workflow = event.target.closest("button[data-open-workflow]");
    if (workflow) openWorkflowRecord(workflow.dataset.openWorkflow);
  });
}

function savedResources() {
  return [...state.saved].map((id) => indexes.resources.get(id)).filter(Boolean);
}

function shortlistMarkdown() {
  const items = savedResources().map(
    (resource) => `- [${resource.name.replaceAll("]", "\\]")}](${resource.url}) - ${resource.description}`,
  );
  return `# Awesome Defence shortlist\n\n${items.join("\n")}\n`;
}

function renderShortlist() {
  const resources = savedResources();
  const list = resources.map((resource) => `<li class="shortlist-item">
    <button class="shortlist-item-main" type="button" data-open-resource="${escapeHtml(resource.id)}">
      <span>${escapeHtml(resource.name)}</span>
      <small>${escapeHtml(displayTitle(resource.primarySection))}</small>
    </button>
    <div class="shortlist-item-actions">
      <a href="${escapeHtml(resource.url)}" target="_blank" rel="noreferrer" aria-label="Open ${escapeHtml(resource.name)} project" title="Open project">
        ${icon("external")}
      </a>
      <button type="button" data-remove-saved="${escapeHtml(resource.id)}" aria-label="Remove ${escapeHtml(resource.name)} from shortlist" title="Remove from shortlist">
        ${icon("trash")}
      </button>
    </div>
  </li>`).join("");

  elements.shortlistContent.innerHTML = `<div class="shortlist-intro">
    <p>Saved in this browser</p>
    <h2 id="shortlist-title">${resultLabel(resources.length)} saved</h2>
  </div>
  ${resources.length
    ? `<ul class="shortlist-list">${list}</ul>`
    : `<div class="shortlist-empty">
        ${icon("bookmark")}
        <h3>No saved resources</h3>
        <p>Use the bookmark button on any entry.</p>
      </div>`}`;
  elements.shortlistCopy.disabled = resources.length === 0;
  elements.shortlistDownload.disabled = resources.length === 0;
}

function openShortlist() {
  renderShortlist();
  if (!elements.shortlistDialog.open) elements.shortlistDialog.showModal();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

function downloadShortlist() {
  const blob = new Blob([shortlistMarkdown()], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "awesome-defence-shortlist.md";
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("Shortlist downloaded");
}

function bindCatalogueEvents() {
  const toggle = document.querySelector("#toggle-quick");
  const filters = document.querySelector("#more-filters");
  toggle.addEventListener("click", () => {
    filters.hidden = !filters.hidden;
    toggle.setAttribute("aria-expanded", String(!filters.hidden));
  });
  elements.search.addEventListener("input", (event) => {
    const query = event.target.value.trim();
    if (query === state.query) return;
    state.query = query;
    resetVisible();
    render({ animate: false, animateCards: false });
  });

  elements.search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    // Skip the domain sidebar without opening an external project.
    const first = workflowResults.querySelector("a")
      || elements.grid.querySelector("h3 a, [data-clear-empty]");
    first?.focus();
  });

  elements.searchClear.addEventListener("click", () => {
    state.query = "";
    resetVisible();
    render();
    elements.search.focus();
  });

  elements.domainNav.addEventListener("click", (event) => {
    const group = event.target.closest("button[data-filter-group]");
    const section = event.target.closest("button[data-section]");
    if (group) setGroup(group.dataset.filterGroup);
    else if (section) setSection(section.dataset.section);
  });

  elements.mobileGroup.addEventListener("change", (event) => setGroup(event.target.value));
  elements.mobileDomain.addEventListener("change", (event) => {
    if (event.target.value) setSection(event.target.value);
    else setGroup(elements.mobileGroup.value);
  });

  elements.tagFilters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-tag]");
    if (button) toggleTag(button.dataset.tag);
  });

  elements.grid.addEventListener("click", (event) => {
    const section = event.target.closest("button[data-filter-section]");
    const tag = event.target.closest("button[data-filter-tag]");
    const clear = event.target.closest("button[data-clear-empty]");
    const save = event.target.closest("button[data-save-resource]");
    const details = event.target.closest("button[data-open-resource]");
    if (section) setSection(section.dataset.filterSection);
    else if (tag) toggleTag(tag.dataset.filterTag);
    else if (clear) clearFilters();
    else if (save) toggleSaved(save.dataset.saveResource);
    else if (details) openResource(details.dataset.openResource);
  });

  elements.activeFilters.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-remove]");
    if (!button) return;
    if (button.dataset.remove === "query") state.query = "";
    if (button.dataset.remove === "group") state.group = "";
    if (button.dataset.remove === "section") state.section = "";
    if (Object.hasOwn(state.facts, button.dataset.remove)) delete state.facts[button.dataset.remove];
    if (button.dataset.remove === "tag") state.tags.delete(button.dataset.value);
    if (button.dataset.remove === "featured") state.featured = false;
    if (button.dataset.remove === "saved") state.savedOnly = false;
    resetVisible();
    render();
  });

  elements.featuredOnly.addEventListener("change", (event) => {
    state.featured = event.target.checked;
    resetVisible();
    render();
  });

  elements.savedOnly.addEventListener("change", (event) => {
    state.savedOnly = event.target.checked;
    resetVisible();
    render();
  });

  elements.sortOrder.addEventListener("change", (event) => {
    state.sort = event.target.value;
    render();
  });

  elements.gridView.addEventListener("click", () => {
    state.view = "grid";
    storePreference("awesome-defence-view", state.view);
    render();
  });

  elements.listView.addEventListener("click", () => {
    state.view = "list";
    storePreference("awesome-defence-view", state.view);
    render();
  });

  elements.clearFilters.addEventListener("click", clearFilters);
  elements.loadMore.addEventListener("click", () => {
    state.visible += PAGE_SIZE;
    renderResults();
    writeUrlState();
  });
}

function bindDialogEvents() {
  elements.shortlistOpen.addEventListener("click", openShortlist);
  elements.shortlistClose.addEventListener("click", () => elements.shortlistDialog.close());
  elements.shortlistDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    elements.shortlistDialog.close();
  });
  elements.shortlistDialog.addEventListener("click", (event) => {
    if (event.target === elements.shortlistDialog) elements.shortlistDialog.close();
  });
  elements.shortlistContent.addEventListener("click", (event) => {
    const remove = event.target.closest("button[data-remove-saved]");
    const details = event.target.closest("button[data-open-resource]");
    if (remove) toggleSaved(remove.dataset.removeSaved);
    else if (details) openResource(details.dataset.openResource);
  });
  elements.shortlistCopy.addEventListener("click", async () => {
    await copyText(shortlistMarkdown());
    showToast("Shortlist copied as Markdown");
  });
  elements.shortlistDownload.addEventListener("click", downloadShortlist);

  elements.aboutOpeners.forEach((button) => {
    button.addEventListener("click", () => {
      if (!elements.aboutDialog.open) elements.aboutDialog.showModal();
    });
  });
  elements.aboutClose.addEventListener("click", () => elements.aboutDialog.close());
  elements.aboutDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    elements.aboutDialog.close();
  });
  elements.aboutDialog.addEventListener("click", (event) => {
    if (event.target === elements.aboutDialog) elements.aboutDialog.close();
  });

  elements.resourceDialogClose.addEventListener("click", () => closeResource());
  elements.resourceDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeResource();
  });
  elements.resourceDialog.addEventListener("click", (event) => {
    if (event.target === elements.resourceDialog) closeResource();
  });
  elements.resourceDialogContent.addEventListener("click", async (event) => {
    const save = event.target.closest("button[data-save-resource]");
    const compare = event.target.closest("button[data-compare-resource]");
    const details = event.target.closest("button[data-open-resource]");
    const section = event.target.closest("button[data-detail-section]");
    const tag = event.target.closest("button[data-detail-tag]");
    const copy = event.target.closest("button[data-copy-resource-link]");
    const workflow = event.target.closest("button[data-open-workflow]");
    if (save) toggleSaved(save.dataset.saveResource);
    else if (compare) toggleCompared(compare.dataset.compareResource);
    else if (details) openResource(details.dataset.openResource);
    else if (workflow && indexes.workflows.has(workflow.dataset.openWorkflow)) {
      openWorkflowRecord(workflow.dataset.openWorkflow, "replace");
    }
    else if (section) leaveResourceForFilter(() => {
      state.section = section.dataset.detailSection;
      state.group = "";
    });
    else if (tag) leaveResourceForFilter(() => {
      state.tags.add(tag.dataset.detailTag);
    });
    else if (copy) {
      await copyText(window.location.href);
      showToast("Resource link copied");
    }
  });

  window.addEventListener("popstate", () => {
    const previous = dialogOrigin;
    const returning = previous && !new URLSearchParams(location.search).has("resource");
    readUrlState({ keepComparison: returning && previous.mode === "compare" });
    render({ animate: false, animateCards: false });
    syncResourceDialog();
    if (returning && state.mode === previous.mode) {
      const opener = modeTarget(state.mode)?.querySelector(`[data-open-resource="${CSS.escape(previous.id)}"]`);
      (opener || (state.mode === "compare" ? elements.comparePicker : elements.search)).focus({ preventScroll: true });
      window.scrollTo(0, previous.scroll);
    }
    if (returning) dialogOrigin = null;
  });
}

function setTheme(theme, persist = true) {
  document.documentElement.dataset.theme = theme;
  if (persist) storePreference("awesome-defence-theme", theme);
  const dark = theme === "dark";
  elements.themeToggle.innerHTML = icon(dark ? "sun" : "moon");
  elements.themeToggle.setAttribute("aria-label", dark ? "Use light theme" : "Use dark theme");
  elements.themeToggle.title = dark ? "Use light theme" : "Use dark theme";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#161513" : "#f7f5f2";
}

function bindTheme() {
  setTheme(document.documentElement.dataset.theme, false);
  elements.themeToggle.addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    updateWithTransition(() => setTheme(theme), "theme");
  });
}

async function initialize() {
  bindTheme();
  try {
    const response = await fetch("./catalog.json");
    if (!response.ok) throw new Error(`Catalogue request failed with ${response.status}`);
    state.catalogue = await response.json();
    buildIndexes();
    setupFactFilters();
    readUrlState();

    elements.workflowNavCount.textContent = state.catalogue.meta.workflowCount.toLocaleString();
    elements.workflowNavCount.setAttribute(
      "aria-label",
      `${state.catalogue.meta.workflowCount} ${state.catalogue.meta.workflowCount === 1 ? "workflow" : "workflows"}`,
    );
    elements.domainCountLabel.textContent = `${state.catalogue.meta.sectionCount} domains in ${state.catalogue.meta.groupCount} groups`;

    renderDomainNavigation();
    renderTagFilters();
    bindCatalogueEvents();
    bindModeEvents();
    bindOperationalEvents();
    bindDialogEvents();
    const requestedWorkflow = new URLSearchParams(location.search).get("workflow");
    render({ animate: false });
    syncResourceDialog();
    if (state.mode === "workflows" && !state.resourceId && requestedWorkflow === state.workflowId) focusWorkflow();
    if (state.mode === "compatibility" && location.hash.startsWith("#handoff-")) {
      const destination = document.getElementById(location.hash.slice(1));
      destination?.focus({ preventScroll: true });
      destination?.scrollIntoView({ block: "start" });
    }
  } catch (error) {
    console.error(error);
    elements.resultCount.textContent = "Could not load the catalogue";
    elements.grid.setAttribute("aria-busy", "false");
    elements.grid.innerHTML = `<div class="empty-state error-state" role="alert">
      <span class="empty-index">ERR</span>
      <h3>Could not load the catalogue</h3>
      <p>The full list is still in the repository.</p>
      <a href="${REPOSITORY_URL}" target="_blank" rel="noreferrer">Open the README ${icon("external")}</a>
    </div>`;
  }
}

initialize();

registerSW({
  immediate: true,
  onOfflineReady() {
    showToast("Catalogue ready for offline use");
  },
  onRegisterError(error) {
    console.error("Service worker registration failed", error);
  },
});
