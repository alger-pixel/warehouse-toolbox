(function (window, document) {
  "use strict";
  /*
   * Shared application components remain independent from individual warehouse
   * tool business logic. Tool modules use the services exposed by this shell.
   */
  const appShell = document.getElementById("app-shell");
  const mainContent = document.getElementById("main-content");
  const sectionTitle = document.getElementById("section-title");
  const themeToggle = document.getElementById("theme-toggle");
  const collapseButton = document.getElementById("collapse-button");
  const menuButton = document.getElementById("menu-button");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  let activeToolModule = null;

  const icons = {
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>',
    match: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h11M5 7h.01M8 12h11M5 12h.01M8 17h11M5 17h.01"/></svg>',
    pairing: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 14.5 14.5 9M7.2 16.8l-1.4 1.4a2.8 2.8 0 0 1-4-4l4-4a2.8 2.8 0 0 1 4 0M16.8 7.2l1.4-1.4a2.8 2.8 0 1 1 4 4l-4 4a2.8 2.8 0 0 1-4 0"/></svg>',
    sort: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h11M4 12h8M4 17h5M18 5v14m0 0-3-3m3 3 3-3"/></svg>',
    count: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v14H5zM8 9h8M8 13h5"/></svg>',
    data: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/><circle cx="7" cy="6" r="1"/></svg>',
    calculator: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2"/></svg>',
    warehouse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21V8l9-5 9 5v13M7 21v-8h10v8"/></svg>',
    validation: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="9"/></svg>',
    quality: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/></svg>',
    parts: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/><circle cx="12" cy="12" r="4"/></svg>',
    repair: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4 3-3a7 7 0 0 1-9 9l-6 6-4-4 6-6a7 7 0 0 1 9-9Z"/></svg>',
    receiving: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5V17l-8 4-8-4V7.5Z"/><path d="m4 7.5 8 4 8-4M12 11.5V21M8 5.3l8 4.2"/></svg>'
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
  }

  function pageHeader(title, description) {
    return `<div class="page-header"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div></div>`;
  }

  function getSettings() {
    const stored = window.MkiteStorage.get("settings", null);
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : { theme: "light", sidebarCollapsed: false };
  }

  function toolCard(tool, variant) {
    const active = tool.status === "active";
    const variantClass = variant ? ` ${variant}` : "";
    return `<button class="tool-card${variantClass}" type="button" data-tool-id="${escapeHtml(tool.id)}" data-tool-theme="${escapeHtml(tool.theme || tool.id)}" aria-label="${escapeHtml(tool.name)}${active ? "" : ", coming soon"}"${active ? "" : " disabled"}>
      <span class="tool-icon">${icons[tool.icon] || icons.warehouse}</span>
      ${active ? "" : '<span class="badge badge-muted tool-status">Coming Soon</span>'}
      <span class="tool-copy"><h4>${escapeHtml(tool.name)}</h4><p>${escapeHtml(tool.description)}</p></span><span class="tool-arrow">${icons.arrow}</span>
    </button>`;
  }

  function searchView(options) {
    const tools = options.tools;
    mainContent.innerHTML = `<div class="library-view">${pageHeader(options.title, options.description)}
      <div class="search-hero"><div class="search-field">${icons.search}<label class="sr-only" for="tool-search">Search tools</label><input id="tool-search" type="search" placeholder="Search tools..." autocomplete="off"><button class="icon-button search-clear" id="search-clear" type="button" aria-label="Clear search">×</button></div></div>
      <div class="section-header"><h3>${escapeHtml(options.sectionTitle)}</h3><span id="search-count"></span></div><div class="tool-grid" id="tool-grid"></div></div>`;
    const input = document.getElementById("tool-search"); const clear = document.getElementById("search-clear"); const grid = document.getElementById("tool-grid"); const count = document.getElementById("search-count");
    function update() {
      const query = input.value.trim();
      const matches = query ? window.MkiteToolRegistry.search(query).filter((item) => options.includeAll || item.status === "active") : tools;
      clear.classList.toggle("is-visible", Boolean(query)); count.textContent = `${matches.length} ${matches.length === 1 ? "tool" : "tools"}`;
      grid.innerHTML = matches.length ? matches.map(toolCard).join("") : `<div class="empty-state">${icons.search}<h3>No tools found</h3><p>Try another name or category.</p></div>`;
    }
    input.addEventListener("input", update); clear.addEventListener("click", () => { input.value = ""; update(); input.focus(); }); update();
  }

  function renderDashboard() {
    const inHouseTools = window.MkiteInHouseToolRegistry.all();
    const clientTools = window.MkiteClientToolRegistry.filter();
    const clientGroups = [...new Set(clientTools.map(tool => tool.clientId))];
    const benefitItems = [[icons.match, 'Higher<br>Efficiency'], [icons.count, 'Real-time<br>Visibility'], [icons.parts, 'Stronger<br>Teamwork'], [icons.quality, 'Safer<br>Operations']];
    const kpis = [[icons.warehouse, 'Packages Processed'], [icons.sort, 'Active Picking Lists'], [icons.parts, 'Active Users'], [icons.count, 'Avg. Processing Time']];
    const dashboardInHouseCard = tool => {
      const active = tool.status === 'active';
      return `<button class="dashboard-tool-card" type="button" data-in-house-tool-id="${escapeHtml(tool.id)}" data-dashboard-theme="${escapeHtml(tool.cardTheme || tool.theme || tool.id)}"${active ? '' : ' disabled'}><span class="dashboard-tool-icon">${icons[tool.icon] || icons.warehouse}</span><span class="dashboard-tool-copy"><span class="dashboard-tool-category">${escapeHtml(tool.category)}</span><strong>${escapeHtml(tool.name)}</strong><span>${escapeHtml(tool.description)}</span></span><span class="dashboard-tool-version">${escapeHtml(tool.version)} · ${active ? 'Active' : escapeHtml(tool.status)}</span>${active ? `<span class="dashboard-card-arrow">${icons.arrow}</span>` : ''}</button>`;
    };
    const dashboardClientCard = clientId => {
      const group = clientTools.filter(tool => tool.clientId === clientId);
      const active = group.some(tool => tool.status === 'active');
      const image = clientId === 'B044' ? 'assets/images/B044 Li4Pro battery image.png' : clientId === 'TINECO-TOC' ? 'assets/images/Tineco product image.png' : '';
      return `<button class="dashboard-client-card" type="button" data-route="client-tools" data-client-group="${escapeHtml(clientId)}"><span class="dashboard-client-icon">${clientId === 'B044' ? icons.parts : icons.repair}</span><span class="dashboard-client-copy"><span class="dashboard-client-title"><strong>${escapeHtml(clientId)}</strong><span class="dashboard-client-status">${active ? 'Active' : 'Unavailable'}</span></span><span>${group.length} ${group.length === 1 ? 'Client Tool' : 'Client Tools'}</span></span>${image ? `<img class="dashboard-client-product" src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async">` : ''}</button>`;
    };
    mainContent.innerHTML = `<div class="dashboard-view">
      <section class="dashboard-intro" aria-labelledby="dashboard-title">
        <div class="dashboard-hero-copy"><span class="dashboard-eyebrow">Smart tools. Stronger operations.</span><h2 class="dashboard-title" id="dashboard-title"><img class="dashboard-brand-logo" src="assets/images/MKS LOGO.png" alt="MKS"><span>Warehouse Tools</span></h2><p class="dashboard-subtitle">Streamline today. A more efficient tomorrow.</p><ul class="dashboard-benefits">${benefitItems.map(([icon, label]) => `<li>${icon}<span>${label}</span></li>`).join('')}</ul></div>
        <div class="dashboard-hero-visual" aria-hidden="true"><p class="dashboard-slogan">Real tools.<br>Real operations.<br>A cleaner tomorrow.</p></div>
        <div class="dashboard-search"><div class="search-field">${icons.search}<label class="sr-only" for="tool-search">Search tools</label><input id="tool-search" type="search" placeholder="Search tools, clients, or keywords..." autocomplete="off"><button class="icon-button search-clear" id="search-clear" type="button" aria-label="Clear search">×</button></div></div>
      </section>
      <div class="dashboard-content" id="dashboard-catalog">
        <section class="dashboard-kpis" aria-label="Warehouse metrics">${kpis.map(([icon, label]) => `<article class="dashboard-kpi"><span class="dashboard-kpi-icon">${icon}</span><span class="dashboard-kpi-copy"><strong class="dashboard-kpi-value">—</strong><span class="dashboard-kpi-label">${label}</span></span></article>`).join('')}</section>
        <section class="dashboard-section"><div class="dashboard-section-heading"><div><h3>In House Tools</h3><p>Internal warehouse operations and management tools.</p></div><button class="dashboard-view-all" type="button" data-route="in-house-tools">View all ${icons.arrow}</button></div><div class="dashboard-in-house-grid">${inHouseTools.map(dashboardInHouseCard).join('')}</div></section>
        <section class="dashboard-section dashboard-client-section"><div class="dashboard-section-heading"><div><h3>Client Tools</h3><p>Dedicated tools for specific clients and workflows.</p></div><button class="dashboard-view-all" type="button" data-route="client-tools">View all ${icons.arrow}</button></div><div class="dashboard-client-grid">${clientGroups.map(dashboardClientCard).join('')}<div class="dashboard-client-card is-more"><span class="dashboard-client-icon">${icons.warehouse}</span><span class="dashboard-client-copy"><span class="dashboard-client-title"><strong>More Clients</strong></span><span>Coming Soon</span></span></div></div></section>
      </div>
    </div>`;
    const input = document.getElementById("tool-search"); const clear = document.getElementById("search-clear"); const catalog = document.getElementById("dashboard-catalog");
    const defaultCatalog = catalog.innerHTML;
    function updateDashboardSearch() {
      const query = input.value.trim(); clear.classList.toggle("is-visible", Boolean(query));
      if (!query) { catalog.innerHTML = defaultCatalog; return; }
      const matches = window.MkiteToolRegistry.search(query);
      catalog.innerHTML = `<section class="dashboard-results"><div class="section-header"><h3>Search results</h3><span>${matches.length} ${matches.length === 1 ? "tool" : "tools"}</span></div><div class="tool-grid">${matches.length ? matches.map((tool) => toolCard(tool)).join("") : `<div class="empty-state">${icons.search}<h3>No tools found</h3><p>Try another name or category.</p></div>`}</div></section>`;
    }
    input.addEventListener("input", updateDashboardSearch); clear.addEventListener("click", () => { input.value = ""; updateDashboardSearch(); input.focus(); });
  }

  function renderTools() {
    searchView({ title: "Assisting Tools", description: "Utilities for warehouse operations and data processing.", sectionTitle: "Tool Library", tools: window.MkiteToolRegistry.all(), includeAll: true });
  }

  function inHouseToolCard(tool) {
    const active = tool.status === "active";
    return `<button class="in-house-card" type="button" data-in-house-tool-id="${escapeHtml(tool.id)}" data-in-house-theme="${escapeHtml(tool.cardTheme || tool.theme || tool.id)}"${active ? "" : " disabled"}><span class="in-house-card-icon">${icons[tool.icon] || icons.warehouse}</span><span class="in-house-card-copy"><span class="in-house-card-category">${escapeHtml(tool.category)}</span><strong>${escapeHtml(tool.name)}</strong><span>${escapeHtml(tool.description)}</span></span><span class="in-house-card-meta">${escapeHtml(active ? `${tool.version} · Active` : "Coming Soon")}</span>${active ? `<span class="in-house-card-arrow">${icons.arrow}</span>` : ""}</button>`;
  }

  function renderProjects() {
    const entries=window.MkiteProjectsRegistry.all().filter(entry=>!entry.hidden);
    const entryHtml=entry=>entry.actions?`<article class="projects-entry projects-entry-card projects-entry--${escapeHtml(entry.theme)}">${icons[entry.icon]||icons.count}<div><small>OPERATION NEWS</small><strong>${escapeHtml(entry.name)}</strong><p>${escapeHtml(entry.description||'')}</p><em>${escapeHtml(entry.version||'')} · ${entry.status==='active'?'Active':'Coming Soon'}</em></div><div class="projects-entry-actions">${entry.actions.map(action=>`<button type="button" class="button ${action.primary?'button-primary':'button-secondary'}" data-route="${escapeHtml(action.route)}">${escapeHtml(action.label)}</button>`).join('')}</div></article>`:`<button class="projects-entry projects-entry--${escapeHtml(entry.theme)}" data-route="${escapeHtml(entry.route)}"${entry.status==='active'?'':' disabled'}>${icons[entry.icon]||icons.count}<div><small>${entry.theme==='cases'?'CASE MANAGEMENT':'PROJECT MANAGEMENT'}</small><strong>${escapeHtml(entry.name)}</strong><p>${escapeHtml(entry.description||'')}</p><em>${escapeHtml(entry.version||'')} · ${entry.status==='active'?'Active':'Coming Soon'}</em></div>${icons.arrow}</button>`;
    mainContent.innerHTML=`<div class="projects-library"><header class="projects-heading"><span>MKITE OPERATIONS</span><h2>Projects / Cases / News</h2><p>Manage projects, Cases, and important operational updates.</p></header><div class="section-header"><h3>Operational workspaces</h3><span>${entries.length} available</span></div><div class="projects-grid">${entries.map(entryHtml).join('')}</div></div>`;
  }

  function renderInHouseTools() {
    mainContent.innerHTML = `<div class="in-house-library"><div class="in-house-intro"><div><span class="tool-kicker">MKITE Operations</span><h2>In House Tools</h2><p>Internal warehouse operations and management tools.</p></div><span class="in-house-mark">${icons.receiving}</span></div><div class="in-house-search search-field">${icons.search}<label class="sr-only" for="in-house-search">Search In House Tools</label><input id="in-house-search" type="search" placeholder="Search internal tools..." autocomplete="off"><button class="icon-button search-clear" id="in-house-search-clear" type="button" aria-label="Clear search">×</button></div><section><div class="section-header"><h3>Tool Library</h3><span id="in-house-count"></span></div><div class="in-house-grid" id="in-house-grid"></div></section></div>`;
    const input = document.getElementById("in-house-search"); const clear = document.getElementById("in-house-search-clear"); const grid = document.getElementById("in-house-grid"); const count = document.getElementById("in-house-count");
    function update() { const matches = window.MkiteInHouseToolRegistry.search(input.value); clear.classList.toggle("is-visible", Boolean(input.value.trim())); count.textContent = `${matches.length} ${matches.length === 1 ? "tool" : "tools"}`; grid.innerHTML = matches.length ? matches.map(inHouseToolCard).join("") : `<div class="empty-state">${icons.search}<h3>No internal tools found</h3><p>Try another tool name or category.</p></div>`; }
    input.addEventListener("input", update); clear.addEventListener("click", () => { input.value = ""; update(); input.focus(); }); update();
  }

  function renderInHouseTool(toolId) {
    const tool = window.MkiteInHouseToolRegistry.get(toolId);
    if (!tool || tool.status !== "active") { mainContent.innerHTML = `<div class="client-not-found"><span class="client-mark" aria-hidden="true">?</span><h2>Internal tool unavailable</h2><p>This In House Tool is not available in the current deployment.</p><button class="button button-primary" type="button" data-route="in-house-tools">Back to In House Tools</button></div>`; return; }
    const module = tool.module && window.MkiteInHouseTools ? window.MkiteInHouseTools[tool.module] : null;
    mainContent.innerHTML = `<div class="in-house-tool-page tool-page" data-in-house-theme="${escapeHtml(tool.theme || tool.id)}"><button class="back-link" type="button" data-route="in-house-tools">← In House Tools</button><div class="in-house-tool-hero"><div><span class="tool-kicker">In House Tools / ${escapeHtml(tool.category)}</span><h2>${escapeHtml(tool.name)}</h2><p>${escapeHtml(tool.description)}</p></div><span class="badge">${escapeHtml(tool.version)}</span></div><section class="in-house-tool-module" id="in-house-tool-module">${module ? module.render() : '<div class="placeholder-block">Workspace unavailable</div>'}</section></div>`;
    if (module) { activeToolModule = module; module.init({ root: document.getElementById("in-house-tool-module"), storage: window.MkiteStorage, toast: window.MkiteToast, audio: window.MkiteAudio, tool }); }
  }

  function clientCard(client, isRecent) {
    const tools = window.MkiteClientToolRegistry.forClient(client.id);
    return `<button class="client-card" type="button" data-client-id="${escapeHtml(client.id)}" data-client-theme="${escapeHtml(client.theme || client.id)}">
      ${clientIdentity(client)}
      <span class="client-card-copy">${isRecent ? '<span class="client-card-label">Recently Used</span>' : ""}<strong>${escapeHtml(client.name)}</strong><span>${escapeHtml(client.description)}</span></span>
      <span class="client-card-meta">${tools.length} ${tools.length === 1 ? "tool" : "tools"}</span><span class="client-card-arrow">${icons.arrow}</span>
    </button>`;
  }

  function clientIdentity(client) {
    return client.logo
      ? `<span class="client-logo-wrap"><img src="${escapeHtml(client.logo)}" alt="${escapeHtml(client.name)} logo"></span>`
      : `<span class="client-mark" aria-hidden="true">${escapeHtml(client.shortName || client.name.charAt(0))}</span>`;
  }

  function renderClientTools() {
    const registry = window.MkiteClientToolRegistry, tools = registry.filter();
    const options = key => [...new Set(tools.map(t => t[key]))].sort().map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
    const stats = [['Warehouses', new Set(tools.map(t => t.warehouse)).size], ['Clients', new Set(tools.map(t => t.clientId)).size], ['Tools', tools.length]];
    mainContent.innerHTML = `<div class="client-library client-directory">
      <section class="directory-hero" aria-labelledby="directory-title"><div class="directory-hero-copy"><h2 id="directory-title">CLIENT TOOLS</h2><p>Find the right tools for each client and warehouse.</p><dl class="directory-stats">${stats.map(([label, count]) => `<div><dt>${label}</dt><dd>${count}</dd></div>`).join('')}</dl></div><div class="directory-hero-visual"><p>People<br>Process<br>Possibility</p></div></section>
      <form id="directory-form" class="client-directory-panel"><h3>Filter Tools</h3><p>Filter by warehouse, client or search for a specific tool.</p><div class="client-directory-filters"><label>Warehouse<select id="directory-warehouse"><option value="">All Warehouses</option>${options('warehouse')}</select></label><label>Client ID<select id="directory-client"><option value="">All Clients</option>${options('clientId')}</select></label><label>Tool Search<input id="directory-query" type="search" placeholder="Search name or Tool ID"></label><div class="client-directory-actions"><button class="button" type="submit">SEARCH TOOLS</button><button class="button button-neutral" type="button" id="directory-clear">CLEAR FILTERS</button></div></div></form>
      <section aria-labelledby="directory-available"><div class="directory-section-heading"><h3 id="directory-available">Available Tools</h3><span id="directory-count" role="status"></span></div><div class="client-tool-grid" id="directory-results"></div></section></div>`;
    const warehouse = document.getElementById('directory-warehouse'), client = document.getElementById('directory-client'), query = document.getElementById('directory-query');
    const update = () => { const matches = registry.filter({ warehouse: warehouse.value, clientId: client.value, query: query.value }); document.getElementById('directory-count').textContent = `${matches.length} ${matches.length === 1 ? 'tool' : 'tools'} found`; document.getElementById('directory-header-query').value = query.value; document.getElementById('directory-results').innerHTML = (matches.length ? matches.map(tool => clientToolCard(tool, true)).join('') : '<p class="directory-empty">No tools found. Try adjusting the filters.</p>') + '<div class="directory-coming-soon"><span aria-hidden="true">+</span><h4>More tools coming soon</h4><p>New client tools will appear here.</p></div>'; };
    document.getElementById('directory-form').addEventListener('submit', event => { event.preventDefault(); update(); });
    const headerQuery = document.getElementById('directory-header-query');
    headerQuery.oninput = () => { query.value = headerQuery.value; update(); };
    document.getElementById('directory-header-form').onsubmit = event => { event.preventDefault(); query.value = headerQuery.value; update(); };
    [warehouse, client, query].forEach(input => input.addEventListener('input', update));
    document.getElementById('directory-clear').addEventListener('click', () => { warehouse.value = client.value = query.value = ''; update(); }); update();
  }

  function clientToolCard(tool, directory = false) {
    const active = tool.status === "active";
    if (directory === true) {
      const categoryIcons = { 'Inbound Operations': 'receiving', 'Production / Repair': 'repair', 'Inventory / Reporting': 'count' };
      return `<button class="client-tool-card directory-tool-card" type="button" data-client-id="${escapeHtml(tool.clientId)}" data-client-tool-id="${escapeHtml(tool.route)}" data-warehouse="${escapeHtml(tool.warehouse)}" data-client-card-theme="${escapeHtml(tool.cardTheme || tool.theme || 'blue')}"${active ? '' : ' disabled'}><span class="directory-card-heading"><span class="client-tool-icon">${icons[categoryIcons[tool.category] || tool.icon] || icons.warehouse}</span><span class="client-tool-category">${escapeHtml(tool.category)}</span></span><span class="directory-card-body"><strong>${escapeHtml(tool.clientId)} - ${escapeHtml(tool.name)}</strong><span class="directory-card-description">${escapeHtml(tool.description || '')}</span><span class="directory-card-metadata"><span>Warehouse: ${escapeHtml(tool.warehouse)}</span><span>Client ID: ${escapeHtml(tool.clientId)}</span><span>Tool ID: ${escapeHtml(tool.toolId)}</span></span><span class="directory-card-action">OPEN TOOL ${icons.arrow}</span></span></button>`;
    }

    const statusLabel = tool.status === "coming-soon" ? "Coming Soon" : tool.status === "disabled" ? "Disabled" : tool.version;
    return `<button class="client-tool-card" type="button" data-client-id="${escapeHtml(tool.clientId)}" data-client-tool-id="${escapeHtml(tool.route)}" data-warehouse="${escapeHtml(tool.warehouse)}" data-client-theme="${escapeHtml(tool.theme || tool.clientId)}" data-client-card-theme="${escapeHtml(tool.cardTheme || tool.theme || 'blue')}"${active ? "" : " disabled"}>
      <span class="client-tool-icon">${icons[tool.icon] || icons.warehouse}</span><span class="client-tool-copy"><span class="client-tool-category">${escapeHtml(tool.category)}</span><strong>${escapeHtml(tool.clientId)} - ${escapeHtml(tool.name)}</strong><span>Tool ID: ${escapeHtml(tool.toolId)}</span><span>Warehouse: ${escapeHtml(tool.warehouse)} · Client ID: ${escapeHtml(tool.clientId)}</span><span>OPEN TOOL</span></span><span class="client-tool-version">${escapeHtml(statusLabel)}</span>${active ? `<span class="client-card-arrow">${icons.arrow}</span>` : ""}
    </button>`;
  }

  function renderInvalidClient(title, description) {
    mainContent.innerHTML = `<div class="client-not-found"><span class="client-mark" aria-hidden="true">?</span><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p><button class="button button-primary" type="button" data-route="client-tools">Back to Client Tools</button></div>`;
  }

  function renderClientPool(clientId) {
    const client = window.MkiteClientRegistry.get(clientId);
    if (!client) { renderInvalidClient("Client not found", "This client is not available in the current deployment."); return; }
    window.MkiteStorage.set("client-tools.last-client", client.id);
    const tools = window.MkiteClientToolRegistry.forClient(client.id);
    mainContent.innerHTML = `<div class="client-pool" data-client-theme="${escapeHtml(client.theme || client.id)}"><button class="back-link" type="button" data-route="client-tools">← Back to All Clients</button><div class="client-pool-hero">${clientIdentity(client)}<div><span class="tool-kicker">Client workspace</span><h2>${escapeHtml(client.name)}</h2><p>${escapeHtml(client.description)}</p></div><span class="client-pool-count">${tools.length}<small>available tools</small></span></div>
      <div class="client-search search-field">${icons.search}<label class="sr-only" for="client-tool-search">Search ${escapeHtml(client.name)} tools</label><input id="client-tool-search" type="search" placeholder="Search tools..." autocomplete="off"><button class="icon-button search-clear" id="client-tool-search-clear" type="button" aria-label="Clear search">×</button></div><div id="client-tool-groups"></div></div>`;
    const input = document.getElementById("client-tool-search"); const clear = document.getElementById("client-tool-search-clear"); const groups = document.getElementById("client-tool-groups");
    function update() {
      const matches = window.MkiteClientToolRegistry.search(client.id, input.value); clear.classList.toggle("is-visible", Boolean(input.value.trim()));
      const categorized = matches.reduce((result, tool) => { (result[tool.category] ||= []).push(tool); return result; }, {});
      groups.innerHTML = matches.length ? Object.entries(categorized).map(([category, items]) => `<section class="client-tool-group"><div class="section-header"><h3>${escapeHtml(category)}</h3><span>${items.length}</span></div><div class="client-tool-grid">${items.map(clientToolCard).join("")}</div></section>`).join("") : `<div class="empty-state">${icons.search}<h3>No tools found</h3><p>Try another tool name or category.</p></div>`;
    }
    input.addEventListener("input", update); clear.addEventListener("click", () => { input.value = ""; update(); input.focus(); }); update();
  }

  function renderClientToolWorkspace(clientId, toolId, warehouse) {
    const tool = window.MkiteClientToolRegistry.get(clientId, toolId, warehouse); const client = tool ? { id: tool.clientId, name: tool.clientId, theme: tool.theme, warehouse: tool.warehouse } : null;
    if (!client) { renderInvalidClient("Client not found", "This client is not available in the current deployment."); return; }
    if (!tool || tool.status !== "active") { renderInvalidClient("Tool unavailable", `This ${client.name} tool is not available.`); return; }
    window.MkiteStorage.set("client-tools.last-client", client.id);
    const module = tool.module && window.MkiteClientToolModules ? window.MkiteClientToolModules[tool.module] : null;
    mainContent.innerHTML = `<div class="client-tool-workspace tool-page" data-client-theme="${escapeHtml(client.theme || client.id)}"><button class="back-link" type="button" data-route="client-tools">← Back to Client Tools</button><div class="client-tool-hero"><div><span class="tool-kicker">${escapeHtml(client.name)} · ${escapeHtml(tool.category)}</span><h2>${escapeHtml(tool.name)}</h2><p>${escapeHtml(tool.description)}</p></div><span class="badge">${escapeHtml(tool.version)}</span></div><div class="client-tool-facts"><span><small>Client</small>${escapeHtml(client.name)}</span><span><small>Warehouse</small>${escapeHtml(tool.warehouse)}</span><span><small>Tool ID</small>${escapeHtml(tool.toolId)}</span></div><section class="panel client-tool-module" id="client-tool-module">${module ? module.render() : '<div class="client-tool-placeholder"><h3>Workspace coming soon</h3></div>'}</section></div>`;
    if (module) { activeToolModule = module; module.init({ root: document.getElementById("client-tool-module"), storage: window.MkiteStorage, toast: window.MkiteToast, audio: window.MkiteAudio, client, tool, ...window.MkiteClientToolRegistry.context(tool), clientToolContext: window.MkiteClientToolRegistry.context(tool) }); }
  }

  function renderSettings() {
    const settings = getSettings();
    const api=window.MkiteApiConfig, apiHost=(()=>{try{return new URL(api.baseUrl).host;}catch{return 'Invalid configuration';}})();
    mainContent.innerHTML = `${pageHeader("Settings", "Application preferences and information.")}
      <div class="workspace-stack"><section class="panel"><h3>User Management</h3><p>Manage people and application access.</p><div class="button-row"><button class="button button-primary" type="button" data-route="settings/users">USER CLASS</button><button class="button button-neutral" type="button" disabled>ACCESS CONTROL</button></div></section><section class="panel"><h3>Case Management</h3><p>Maintain operational Case templates and requirements.</p><button class="button button-primary" type="button" data-route="settings/case-categories">CASE CATEGORY</button></section><section class="panel"><div class="panel-header"><div><h3>Appearance</h3><p>Preferences are stored in this browser.</p></div></div><div class="form-control"><label for="settings-theme">Theme</label><select class="select" id="settings-theme"><option value="dark"${settings.theme === "dark" ? " selected" : ""}>Dark</option><option value="light"${settings.theme === "light" ? " selected" : ""}>Light</option></select></div></section>
      <section class="panel"><div class="panel-header"><div><h3>Application Information</h3><p>MKITE Warehouse Tools</p></div><span class="badge">Receiving Live Integration v0.3</span></div><p class="placeholder-block">A modular, browser-based collection of warehouse operations utilities.</p><p class="api-environment"><strong>API: ${escapeHtml(api.environment)}</strong><br><span>${escapeHtml(apiHost)}</span></p></section></div>`;
    document.getElementById("settings-theme").addEventListener("change", (event) => setTheme(event.target.value));
  }

  function renderTool(toolId) {
    const tool = window.MkiteToolRegistry.get(toolId);
    if (!tool) { window.MkiteRouter.navigate({ view: "tools" }); return; }
    if (tool.status !== "active" || !tool.module || !window.MkiteTools[tool.module]) { window.MkiteRouter.navigate({ view: "tools" }); window.MkiteToast.show(`${tool.name} is coming soon`); return; }
    activeToolModule = window.MkiteTools[tool.module]; mainContent.innerHTML = activeToolModule.render(); activeToolModule.init({ root: mainContent, storage: window.MkiteStorage, toast: window.MkiteToast, audio: window.MkiteAudio });
  }

  function setTheme(theme) {
    const safeTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = safeTheme; themeToggle.setAttribute("aria-label", `Switch to ${safeTheme === "dark" ? "light" : "dark"} mode`);
    const settings = getSettings(); settings.theme = safeTheme; window.MkiteStorage.set("settings", settings);
  }

  function setCollapsed(collapsed) {
    appShell.classList.toggle("is-collapsed", collapsed); collapseButton.setAttribute("aria-expanded", String(!collapsed)); collapseButton.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
    const settings = getSettings(); settings.sidebarCollapsed = collapsed; window.MkiteStorage.set("settings", settings);
  }

  function closeMobileMenu() { appShell.classList.remove("is-mobile-open"); menuButton.setAttribute("aria-expanded", "false"); }
  function onRoute(route) {
    if (activeToolModule && activeToolModule.cleanup) activeToolModule.cleanup(); activeToolModule = null;
    let title;
    if (route.view === "operating-dashboard") title = "Operating Dashboard";
    else if (route.view === "dashboard") title = "Production Dashboard";
    else if (route.view === "projects/create-report") title = "Create / Report Project";
    else if (route.view === "operation-news") title = "Operation News";
    else if (route.view === "operation-news/post") title = "Post Operation News";
    else if (route.view === "operation-news/detail") title = "Operation News Detail";
    else if (route.view === "download-center") title = "Download Centre";
    else if (route.view.startsWith("material-production")) title = route.view.endsWith("check-in") ? "Material Check In" : route.view.endsWith("check-out") ? "Material Check Out" : route.view.endsWith("maintenance") ? "Material / Production Maintenance" : "Material / Production";
    else if (route.view === "cases") title = "Case Operations";
    else if (route.view === "cases/create") title = "Create Case";
    else if (route.view === "cases/report") title = "Report Case";
    else if (route.view === "cases/search") title = "Open / Search Case";
    else if (route.view === "cases/view") title = "Case Details";
    else if (route.view === "projects/project") title = "Project Workspace";
    else if (route.view === "settings/users") title = "User Management";
    else if (route.view === "settings/case-categories") title = "Case Category";
    else if (route.view === "tool") title = window.MkiteToolRegistry.get(route.toolId)?.name || "Assisting Tools";
    else if (route.view === "in-house-tool") title = window.MkiteInHouseToolRegistry.get(route.toolId)?.name || "In House Tools";
    else if (route.view === "client-tool") title = window.MkiteClientToolRegistry.get(route.clientId, route.toolId, route.warehouse)?.name || "Client Tool";
    else if (route.view === "client") title = window.MkiteClientRegistry.get(route.clientId)?.name || "Client Tools";
    else title = route.view === "tools" ? "Assisting Tools" : route.view === "client-tools" ? "Client Tools" : route.view === "in-house-tools" ? "In House Tools" : route.view.charAt(0).toUpperCase() + route.view.slice(1);
    sectionTitle.textContent = title; document.title = `${title} | MKITE Warehouse Tools`;
    const navigationRoute = route.view.startsWith("projects") || route.view.startsWith("cases") || route.view.startsWith("operation-news") ? "projects" : route.view.startsWith("material-production") ? "material-production" : route.view.startsWith("settings/") ? "settings" : route.view === "tool" ? "tools" : route.view === "in-house-tool" ? "in-house-tools" : ["client", "client-tool"].includes(route.view) ? "client-tools" : route.view;
    document.querySelectorAll(".nav-item").forEach((item) => { const active = (item.dataset.route||item.dataset.navRoute) === navigationRoute; item.classList.toggle("is-active", active); if (active) item.setAttribute("aria-current", "page"); else item.removeAttribute("aria-current"); });
    if (route.view === "operating-dashboard") { activeToolModule=window.MkiteOperatingDashboard; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "dashboard") renderDashboard();
    else if (route.view === "projects") renderProjects();
    else if (route.view === "projects/create-report") { activeToolModule=window.MkiteProjectsWorkspace; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "projects/project") { activeToolModule=window.MkiteProjectLifecycle; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent,projectId:route.projectId}); }
    else if (route.view === "operation-news") { activeToolModule=window.MkiteNewsList; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "operation-news/post") { activeToolModule=window.MkitePostNews; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "operation-news/detail") { activeToolModule=window.MkiteNewsDetail; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent,newsId:route.newsId}); }
    else if (route.view === "download-center") { activeToolModule=window.MkiteDownloadCenter; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view.startsWith("material-production")) { activeToolModule=window.MkiteMaterialProduction; mainContent.innerHTML=activeToolModule.render(route.view); activeToolModule.init({root:mainContent,view:route.view}); }
    else if (route.view === "cases") { activeToolModule=window.MkiteCaseOperations; mainContent.innerHTML=activeToolModule.renderHub(); }
    else if (route.view === "cases/create") { activeToolModule=window.MkiteCreateCase; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "cases/report") { activeToolModule=window.MkiteReportCase; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "cases/search") { activeToolModule=window.MkiteSearchCase; mainContent.innerHTML=activeToolModule.render(); activeToolModule.init({root:mainContent}); }
    else if (route.view === "cases/view") { activeToolModule=window.MkiteSearchCase; mainContent.innerHTML=activeToolModule.renderFull(); activeToolModule.init({root:mainContent,caseId:route.caseId}); }
    else if (route.view === "tools") renderTools();
    else if (route.view === "client-tools") renderClientTools();
    else if (route.view === "client") renderClientPool(route.clientId);
    else if (route.view === "client-tool") renderClientToolWorkspace(route.clientId, route.toolId, route.warehouse);
    else if (route.view === "in-house-tools") renderInHouseTools();
    else if (route.view === "in-house-tool") renderInHouseTool(route.toolId);
    else if (route.view === "settings/users") { activeToolModule = window.MkiteUserManagement; mainContent.innerHTML = activeToolModule.render(); activeToolModule.init({ root: mainContent }); }
    else if (route.view === "settings/case-categories") { activeToolModule = window.MkiteCaseCategoryManagement; mainContent.innerHTML = activeToolModule.render(); activeToolModule.init({ root: mainContent }); }
    else if (route.view === "settings") renderSettings();
    else renderTool(route.toolId);
    closeMobileMenu(); mainContent.focus({ preventScroll: true });
  }

  document.addEventListener("click", (event) => {
    const routeButton = event.target.closest("[data-route],[data-nav-route]"); if (routeButton) window.MkiteRouter.navigate({ view: routeButton.dataset.route||routeButton.dataset.navRoute });
    const toolButton = event.target.closest("[data-tool-id]"); if (toolButton) { const tool = window.MkiteToolRegistry.get(toolButton.dataset.toolId); if (tool.status === "active") window.MkiteRouter.navigate({ view: "tool", toolId: tool.id }); else window.MkiteToast.show(`${tool.name} is coming soon`); }
    const clientToolButton = event.target.closest("[data-client-tool-id]"); if (clientToolButton && !clientToolButton.disabled) window.MkiteRouter.navigate({ view: "client-tool", warehouse: clientToolButton.dataset.warehouse, clientId: clientToolButton.dataset.clientId, toolId: clientToolButton.dataset.clientToolId });
    const clientButton = event.target.closest("[data-client-id]:not([data-client-tool-id])"); if (clientButton) window.MkiteRouter.navigate({ view: "client", clientId: clientButton.dataset.clientId });
    const inHouseButton = event.target.closest("[data-in-house-tool-id]"); if (inHouseButton && !inHouseButton.disabled) window.MkiteRouter.navigate({ view: "in-house-tool", toolId: inHouseButton.dataset.inHouseToolId });
  });
  themeToggle.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  collapseButton.addEventListener("click", () => setCollapsed(!appShell.classList.contains("is-collapsed")));
  menuButton.addEventListener("click", () => { if (document.querySelector(".client-directory") && window.innerWidth > 767) { setCollapsed(!appShell.classList.contains("is-collapsed")); return; } const open = appShell.classList.toggle("is-mobile-open"); menuButton.setAttribute("aria-expanded", String(open)); });
  sidebarBackdrop.addEventListener("click", closeMobileMenu);
  document.getElementById("topbar-search").addEventListener("click", () => { window.MkiteRouter.navigate({ view: "tools" }); window.setTimeout(() => document.getElementById("tool-search")?.focus(), 0); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMobileMenu(); if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) { event.preventDefault(); window.MkiteRouter.navigate({ view: "tools" }); window.setTimeout(() => document.getElementById("tool-search")?.focus(), 0); } });

  const logo = document.querySelector(".brand-logo");
  const brand = logo.closest(".brand");
  logo.addEventListener("error", () => {
    if (!brand.classList.contains("uses-legacy-logo")) { brand.classList.add("uses-legacy-logo"); logo.src = "assets/images/mkite-logo.png"; }
    else logo.alt = "MKITE International logo unavailable";
  });
  const settings = getSettings(); setTheme(settings.theme); setCollapsed(Boolean(settings.sidebarCollapsed));
  window.MkiteRouter.beforeChange(() => !activeToolModule?.canLeave || activeToolModule.canLeave());
  window.MkiteRouter.start(onRoute);
}(window, document));
