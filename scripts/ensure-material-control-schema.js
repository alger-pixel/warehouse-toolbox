#!/usr/bin/env node

const APP_TOKEN = 'FGLSbhJ8taJ9KNsIp22cq9xDnuh';
const API_BASE = 'https://open.feishu.cn/open-apis';

const TARGETS = [
  {
    key: 'materialClass',
    label: 'MATERIAL CLASS',
    tableId: 'tbliawQaxMQTjouT',
    viewId: 'vew4Zuf49o',
    expectedTableName: 'MATERIAL CLASS',
    allowBusinessRecords: true,
    readOnly: false,
    primaryField: 'MATERIAL SKU',
    fields: [
      { name: 'MATERIAL SKU', type: 1, primary: true },
      { name: 'MATERIAL NAME', type: 1 },
      { name: 'MATERIAL CATEGORY', type: 3, options: ['PACKAGING', 'PRODUCTION SUPPLY', 'CLEANING', 'OFFICE', 'OTHER'] },
      { name: 'UNIT', type: 3, options: ['PCS', 'ROLL', 'BOX', 'PACK', 'SET', 'KG', 'L', 'M', 'PAIR', 'OTHER'] },
      { name: 'STATUS', type: 3, options: ['ACTIVE', 'INACTIVE'] },
      { name: 'PACKING SIZE', type: 1 },
      { name: 'CURRENT QUANTITY', type: 2, formatter: '0.00' },
      { name: 'CURRENT LOCATION', type: 1 },
      { name: 'TOTAL CHECK IN', type: 2, formatter: '0.00' },
      { name: 'PRODUCTION USAGE', type: 2, formatter: '0.00' },
      { name: 'TOTAL DISPOSAL', type: 2, formatter: '0.00' },
      { name: 'NET ADJUSTMENT', type: 2, formatter: '0.00' },
      { name: 'UNIT PRICE CAD', type: 2, formatter: '0.00' },
      {
        name: 'INVENTORY VALUE CAD',
        type: 20,
        formatter: '0.00',
        formula: ({ fieldIds, tableId }) =>
          `bitable::$table[${tableId}].$field[${fieldIds['CURRENT QUANTITY']}] * $field[${fieldIds['UNIT PRICE CAD']}]`,
        formulaDependencies: ['CURRENT QUANTITY', 'UNIT PRICE CAD'],
        optionalFormula: true,
      },
      { name: 'PURCHASE FROM', type: 1 },
      { name: 'MATERIAL PIC', type: 17 },
      { name: 'MINIMUM STOCK', type: 2, formatter: '0.00' },
      {
        name: 'STOCK STATUS',
        type: 20,
        formula: ({ fieldIds, tableId }) =>
          `IF(bitable::$table[${tableId}].$field[${fieldIds['CURRENT QUANTITY']}]<=0,"OUT OF STOCK",IF($field[${fieldIds['CURRENT QUANTITY']}]<=$field[${fieldIds['MINIMUM STOCK']}],"LOW STOCK","NORMAL"))`,
        formulaDependencies: ['CURRENT QUANTITY', 'MINIMUM STOCK'],
        optionalFormula: true,
      },
      { name: 'CREATED DATE', type: 1001 },
      { name: 'UPDATED DATE', type: 1002 },
      { name: 'DISPLAY NAME', type: 1 },
      { name: 'PACKING SIZE IN', type: 1 },
      { name: 'PACKING SIZE CM', type: 1 },
      { name: 'SIZE INPUT UNIT', type: 3, options: ['IN', 'CM'] },
      { name: 'LENGTH IN', type: 2, formatter: '0.00' },
      { name: 'WIDTH IN', type: 2, formatter: '0.00' },
      { name: 'HEIGHT IN', type: 2, formatter: '0.00' },
      { name: 'LENGTH CM', type: 2, formatter: '0.00' },
      { name: 'WIDTH CM', type: 2, formatter: '0.00' },
      { name: 'HEIGHT CM', type: 2, formatter: '0.00' },
    ],
  },
  {
    key: 'materialTransaction',
    label: 'MATERIAL TRANSACTION',
    tableId: 'tblCsAnPrjEg8nFP',
    viewId: 'vewv4wrRrg',
    expectedTableName: 'MATERIAL TRANSACTION',
    acceptedLegacyTableNames: ['MATERIAL TRANSACTION CLASS'],
    allowBusinessRecords: true,
    primaryField: 'TRANSACTION ID',
    fields: [
      { name: 'TRANSACTION ID', type: 1, primary: true },
      { name: 'MATERIAL SKU', type: 1 },
      { name: 'MATERIAL NAME', type: 1 },
      { name: 'ACTION', type: 3, options: ['CHECK IN', 'CHECK OUT', 'ADJUSTMENT'] },
      { name: 'ACTION TYPE', type: 3, options: ['PURCHASING', 'PRODUCTION USE', 'DISPOSAL', 'RETURN', 'TRANSFER', 'INVENTORY ADJUSTMENT', 'OPENING BALANCE', 'OTHER'], extendOptions: true },
      { name: 'QUANTITY', type: 2, formatter: '0.00' },
      { name: 'UNIT', type: 1 },
      { name: 'ACTION DATE', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'ACTED BY', type: 1 },
      { name: 'FROM LOCATION', type: 1 },
      { name: 'TO LOCATION', type: 1 },
      { name: 'UNIT PRICE CAD', type: 2, formatter: '0.00' },
      { name: 'PURCHASE FROM', type: 1 },
      { name: 'REFERENCE / NOTE', type: 1 },
      { name: 'EVIDENCE', type: 17 },
      { name: 'CREATED AT', type: 1001 },
      { name: 'OPERATION ID', type: 1 },
      { name: 'PRODUCTION ACTION ID', type: 1 },
      { name: 'PRODUCTION ACTION', type: 1 },
      { name: 'CLIENT ID', type: 1 },
      { name: 'ACTOR TYPE', type: 3, options: ['HUMAN', 'SYSTEM'] },
      { name: 'ACTOR ID', type: 1 },
      { name: 'AUDIT SOURCE', type: 1 },
      { name: 'SOURCE RECORD KEY', type: 1 },
    ],
  },
  {
    key: 'productionActionClass',
    label: 'PRODUCTION ACTION CLASS',
    tableId: 'tblaJg024D4gOEMC',
    viewId: 'vewvOBNZ4D',
    expectedTableName: 'PRODUCTION ACTION CLASS',
    acceptedLegacyTableNames: ['PRODUCTION ACTIONS CLASS'],
    allowBusinessRecords: true,
    primaryField: 'PRODUCTION ACTION ID',
    fields: [
      { name: 'PRODUCTION ACTION ID', type: 1, primary: true },
      { name: 'CLIENT ID', type: 1 },
      { name: 'PRODUCTION NAME', type: 1 },
      { name: 'STATUS', type: 3, options: ['ACTIVE', 'INACTIVE'] },
      { name: 'CREATED DATE', type: 1001 },
      { name: 'CREATED BY', type: 1 },
      { name: 'AUTOMATIC MATERIAL CHECK OUT', type: 3, options: ['OFF', 'ON'] },
      { name: 'SOURCE BASE APP TOKEN', type: 1 },
      { name: 'SOURCE TABLE ID', type: 1 },
      { name: 'SOURCE PROJECT FIELD ID', type: 1 },
      { name: 'SOURCE QUANTITY FIELD ID', type: 1 },
      { name: 'SOURCE MATCH STRING', type: 1 },
      { name: 'SOURCE MATCH MODE', type: 3, options: ['CONTAINS', 'EXACT', 'STARTS_WITH', 'ENDS_WITH'], extendOptions: true },
      { name: 'SOURCE CASE SENSITIVE', type: 3, options: ['YES', 'NO'] },
      { name: 'CHECK OUT AWAITING TIME (MIN)', type: 2, formatter: '0.00' },
      { name: 'INTEGRATION STATUS', type: 3, options: ['ACTIVE', 'PAUSED', 'INVALID'] },
    ],
  },
  {
    key: 'productionMaterialRecipe',
    label: 'PRODUCTION MATERIAL RECIPE',
    tableId: 'tblwn1whP8Uz6KPC',
    viewId: 'vewepLP5G7',
    expectedTableName: 'PRODUCTION MATERIAL RECIPE',
    expectedRecordCount: 0,
    primaryField: 'RECIPE LINE ID',
    fields: [
      { name: 'RECIPE LINE ID', type: 1, primary: true },
      { name: 'PRODUCTION ACTION ID', type: 1 },
      { name: 'MATERIAL SKU', type: 1 },
      { name: 'USAGE PER PRODUCTION UNIT', type: 2, formatter: '0.00' },
      { name: 'UNIT SNAPSHOT', type: 1 },
      { name: 'STATUS', type: 3, options: ['ACTIVE', 'INACTIVE'] },
      { name: 'SORT ORDER', type: 2, formatter: '0.00' },
      { name: 'CREATED AT', type: 1001 },
      { name: 'UPDATED AT', type: 1002 },
      { name: 'UPDATED BY', type: 1 },
    ],
  },
  {
    key: 'productionResultAutomation',
    label: 'PRODUCTION RESULT AUTOMATION',
    tableId: 'tblJP3ckhAW780UD',
    viewId: 'vewKR8nnEJ',
    expectedTableName: 'PRODUCTION RESULT AUTOMATION',
    expectedRecordCount: 0,
    primaryField: 'AUTOMATION RECORD ID',
    fields: [
      { name: 'AUTOMATION RECORD ID', type: 1, primary: true },
      { name: 'SOURCE BASE ID', type: 1 },
      { name: 'SOURCE TABLE ID', type: 1 },
      { name: 'SOURCE RECORD ID', type: 1 },
      { name: 'PRODUCTION ACTION ID', type: 1 },
      { name: 'SOURCE PROJECT VALUE', type: 1 },
      { name: 'SOURCE QUANTITY', type: 2, formatter: '0.00' },
      { name: 'PROCESSED QUANTITY', type: 2, formatter: '0.00' },
      { name: 'PENDING DELTA', type: 2, formatter: '0.00' },
      { name: 'SOURCE CREATED TIME', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'SOURCE MODIFIED TIME', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'RELEVANT FINGERPRINT', type: 1 },
      { name: 'LAST RELEVANT CHANGE AT', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'CHECKOUT DUE AT', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'AWAITING MINUTES', type: 2, formatter: '0.00' },
      { name: 'STATUS', type: 3, options: ['BASELINED', 'PENDING', 'PROCESSING', 'COMPLETED', 'NO_CHANGE', 'REVIEW_REQUIRED', 'FAILED', 'REQUIRES_RECONCILIATION', 'PAUSED'] },
      { name: 'LAST EVENT ID', type: 1 },
      { name: 'LAST SCAN AT', type: 5, dateFormatter: 'yyyy-MM-dd HH:mm' },
      { name: 'MATERIAL REQUEST ID', type: 1 },
      { name: 'MATERIAL OPERATION ID', type: 1 },
      { name: 'SAFE ERROR CODE', type: 1 },
      { name: 'REVIEW TYPE', type: 1 },
      { name: 'CREATED AT', type: 1001 },
      { name: 'UPDATED AT', type: 1002 },
    ],
  },
];

function parseArgs(argv) {
  const values = argv.slice(2);
  const flags = new Set(values);
  if (flags.has('--help')) {
    console.log('Usage: node scripts/ensure-material-control-schema.js [--apply] [--target=materialClass|materialTransaction|productionActionClass|productionMaterialRecipe|productionResultAutomation]');
    process.exit(0);
  }
  const targetArg = values.find((value) => value.startsWith('--target='));
  return { apply: flags.has('--apply'), targetKey: targetArg ? targetArg.slice('--target='.length) : '' };
}

async function getTenantToken() {
  const appId = String(process.env.FEISHU_APP_ID || '').trim();
  const appSecret = String(process.env.FEISHU_APP_SECRET || '').trim();
  if (!appId || !appSecret) throw new Error('FEISHU_APP_ID and FEISHU_APP_SECRET are required.');
  const response = await fetch(`${API_BASE}/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.code !== 0 || !payload.tenant_access_token) {
    throw new Error(`Feishu authentication failed (HTTP ${response.status}, code ${payload.code ?? 'unknown'}): ${payload.msg || 'unknown error'}`);
  }
  return payload.tenant_access_token;
}

async function api(token, path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=utf-8',
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.code !== 0) {
    const error = new Error(`Feishu API failed for ${options.method || 'GET'} ${path} (HTTP ${response.status}, code ${payload.code ?? 'unknown'}): ${payload.msg || 'unknown error'}`);
    error.httpStatus = response.status;
    error.feishuCode = payload.code;
    throw error;
  }
  return payload.data || {};
}

async function listAll(token, path) {
  const items = [];
  let pageToken = '';
  do {
    const separator = path.includes('?') ? '&' : '?';
    const suffix = `${separator}page_size=100${pageToken ? `&page_token=${encodeURIComponent(pageToken)}` : ''}`;
    const data = await api(token, `${path}${suffix}`);
    items.push(...(data.items || []));
    pageToken = data.has_more ? String(data.page_token || '') : '';
  } while (pageToken);
  return items;
}

const tablesPath = () => `/bitable/v1/apps/${APP_TOKEN}/tables`;
const fieldsPath = (tableId) => `/bitable/v1/apps/${APP_TOKEN}/tables/${tableId}/fields`;
const recordsPath = (tableId) => `/bitable/v1/apps/${APP_TOKEN}/tables/${tableId}/records`;
const viewsPath = (tableId) => `/bitable/v1/apps/${APP_TOKEN}/tables/${tableId}/views`;

function isBlankValue(value) {
  if (value == null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
}

function assertRecordsBlank(records, target, fields) {
  const computedFieldNames = new Set(
    fields
      .filter((field) => [20, 1001, 1002].includes(Number(field.type)))
      .map((field) => field.field_name)
  );
  const nonBlank = records.filter((record) =>
    Object.entries(record.fields || {}).some(
      ([name, value]) => !computedFieldNames.has(name) && !isBlankValue(value)
    )
  );
  if (nonBlank.length) {
    throw new Error(`${target.label} contains ${nonBlank.length} record(s) with data; schema mutation stopped.`);
  }
}

function propertyFor(field, context) {
  if (field.type === 3) {
    return { options: field.options.map((name, index) => ({ name, color: index % 8 })) };
  }
  if (field.type === 2) return { formatter: field.formatter || '0.00' };
  if (field.type === 5) return { date_formatter: field.dateFormatter || 'yyyy-MM-dd HH:mm', auto_fill: false };
  if (field.type === 20) {
    const property = { formula_expression: field.formula(context) };
    if (field.formatter) property.formatter = field.formatter;
    return property;
  }
  return undefined;
}

function buildBody(field, context) {
  const body = { field_name: field.name, type: field.type };
  const property = propertyFor(field, context);
  if (property) body.property = property;
  return body;
}

function optionNames(field) {
  return (field.property?.options || []).map((option) => option.name);
}

function optionExtensionNeeded(field, expected) {
  if (!expected.extendOptions) return false;
  const actual = optionNames(field);
  if (JSON.stringify(actual) === JSON.stringify(expected.options)) return false;
  const retained = expected.options.filter((name) => actual.includes(name));
  return JSON.stringify(actual) === JSON.stringify(retained) && actual.every((name) => expected.options.includes(name));
}

function assertExistingField(field, expected, context, { allowOptionExtension = true } = {}) {
  if (Number(field.type) !== expected.type) {
    throw new Error(`${context.label}: field "${expected.name}" exists with type ${field.type}; expected ${expected.type}.`);
  }
  if (expected.primary && !field.is_primary) {
    throw new Error(`${context.label}: field "${expected.name}" exists but is not primary.`);
  }
  if (expected.options) {
    const actual = optionNames(field);
    if (JSON.stringify(actual) !== JSON.stringify(expected.options) && !(allowOptionExtension && optionExtensionNeeded(field, expected))) {
      throw new Error(`${context.label}: field "${expected.name}" options conflict. Expected ${JSON.stringify(expected.options)}, got ${JSON.stringify(actual)}.`);
    }
  }
  if (expected.type === 2 && field.property?.formatter !== (expected.formatter || '0.00')) {
    throw new Error(`${context.label}: field "${expected.name}" number formatter conflicts.`);
  }
  if (expected.type === 5 && field.property?.date_formatter !== (expected.dateFormatter || 'yyyy-MM-dd HH:mm')) {
    throw new Error(`${context.label}: field "${expected.name}" date formatter conflicts.`);
  }
  if (expected.type === 20) {
    const expression = expected.formula(context);
    const normalizeFormula = (value) => String(value || '').replace(/\s*\*\s*/g, '*');
    if (normalizeFormula(field.property?.formula_expression) !== normalizeFormula(expression)) {
      throw new Error(`${context.label}: field "${expected.name}" formula conflicts with the approved expression.`);
    }
    if (expected.formatter && field.property?.formatter !== expected.formatter) {
      throw new Error(`${context.label}: field "${expected.name}" formula formatter conflicts.`);
    }
  }
}

async function inspectTarget(token, target, tables) {
  const table = tables.find((item) => item.table_id === target.tableId);
  if (!table) throw new Error(`${target.label}: target table ${target.tableId} is not present in Base ${APP_TOKEN}.`);
  const acceptedNames = [target.expectedTableName, ...(target.acceptedLegacyTableNames || [])];
  if (!acceptedNames.includes(table.name)) {
    throw new Error(`${target.label}: table name changed. Expected "${target.expectedTableName}", got "${table.name}".`);
  }
  const [fields, records, views] = await Promise.all([
    listAll(token, fieldsPath(target.tableId)),
    listAll(token, recordsPath(target.tableId)),
    listAll(token, viewsPath(target.tableId)),
  ]);
  const view = views.find((item) => item.view_id === target.viewId);
  if (!view) throw new Error(`${target.label}: target view ${target.viewId} is not present in table ${target.tableId}.`);
  if (Number.isInteger(target.expectedRecordCount) && records.length !== target.expectedRecordCount) {
    throw new Error(`${target.label}: expected ${target.expectedRecordCount} records, found ${records.length}; stopped.`);
  }
  if (!target.allowBusinessRecords) assertRecordsBlank(records, target, fields);
  return { table, fields, records, views, view };
}

function fieldMap(fields) {
  return Object.fromEntries(fields.map((field) => [field.field_name, field]));
}

function formulaContext(target, fields) {
  return {
    tableId: target.tableId,
    label: target.label,
    fieldIds: Object.fromEntries(fields.map((field) => [field.field_name, field.field_id])),
  };
}

async function freshMutationContext(token, target) {
  const tables = await listAll(token, tablesPath());
  const state = await inspectTarget(token, target, tables);
  return { ...state, context: formulaContext(target, state.fields) };
}

async function updatePrimary(token, target, state, apply, report) {
  const desired = target.fields[0];
  const existing = fieldMap(state.fields)[desired.name];
  if (existing) {
    assertExistingField(existing, desired, formulaContext(target, state.fields));
    report.skipped.push(desired.name);
    return;
  }
  const primaryFields = state.fields.filter((field) => field.is_primary);
  if (primaryFields.length !== 1 || Number(primaryFields[0].type) !== 1) {
    throw new Error(`${target.label}: cannot safely identify one Text primary field for rename.`);
  }
  if (!apply) {
    report.planned.push(`rename ${primaryFields[0].field_name} -> ${desired.name}`);
    return;
  }
  const fresh = await freshMutationContext(token, target);
  const livePrimary = fresh.fields.find((field) => field.field_id === primaryFields[0].field_id);
  if (!livePrimary || !livePrimary.is_primary || Number(livePrimary.type) !== 1) {
    throw new Error(`${target.label}: primary field changed before rename; stopped.`);
  }
  await api(token, `${fieldsPath(target.tableId)}/${livePrimary.field_id}`, {
    method: 'PUT',
    body: JSON.stringify({ field_name: desired.name, type: 1 }),
  });
  report.created.push(desired.name);
}

async function ensureField(token, target, expected, apply, report) {
  const state = await freshMutationContext(token, target);
  const byName = fieldMap(state.fields);
  const existing = byName[expected.name];
  if (existing) {
    assertExistingField(existing, expected, state.context);
    if (optionExtensionNeeded(existing, expected)) {
      if (!apply) {
        report.planned.push(`update ${expected.name} options`);
        return;
      }
      const existingOptions = new Map((existing.property?.options || []).map((option) => [option.name, option]));
      const options = expected.options.map((name, index) => existingOptions.get(name) || { name, color: index % 8 });
      await api(token, `${fieldsPath(target.tableId)}/${existing.field_id}`, {
        method: 'PUT',
        body: JSON.stringify({
          field_name: existing.field_name,
          type: existing.type,
          property: { ...(existing.property || {}), options },
        }),
      });
      report.updated.push(expected.name);
      return;
    }
    report.skipped.push(expected.name);
    return;
  }
  if (!apply) {
    const approvedNames = target.fields.map((field) => field.name);
    const expectedIndex = approvedNames.indexOf(expected.name);
    for (const dependency of expected.formulaDependencies || []) {
      const dependencyIndex = approvedNames.indexOf(dependency);
      if (dependencyIndex < 0 || dependencyIndex >= expectedIndex) {
        throw new Error(`${target.label}: formula dependency "${dependency}" is not defined before "${expected.name}" in the approved schema.`);
      }
    }
    report.planned.push(`create ${expected.name} (type ${expected.type})`);
    return;
  }
  for (const dependency of expected.formulaDependencies || []) {
    if (!byName[dependency]) throw new Error(`${target.label}: formula dependency "${dependency}" is missing for "${expected.name}".`);
  }
  try {
    await api(token, fieldsPath(target.tableId), {
      method: 'POST',
      body: JSON.stringify(buildBody(expected, state.context)),
    });
    report.created.push(expected.name);
  } catch (error) {
    if (expected.optionalFormula) {
      const verify = await freshMutationContext(token, target);
      if (fieldMap(verify.fields)[expected.name]) throw error;
      report.pending.push({ name: expected.name, reason: error.message });
      return;
    }
    throw error;
  }
}

async function ensureTarget(token, target, initial, apply) {
  const report = { label: target.label, tableId: target.tableId, tableName: initial.table.name, initialFields: initial.fields.length, initialRecords: initial.records.length, created: [], updated: [], skipped: [], planned: [], pending: [] };
  if (target.readOnly) {
    const byName = fieldMap(initial.fields);
    const context = formulaContext(target, initial.fields);
    for (const expected of target.fields) {
      const existing = byName[expected.name];
      if (!existing) throw new Error(`${target.label}: read-only verification failed; missing "${expected.name}".`);
      assertExistingField(existing, expected, context, { allowOptionExtension: false });
      report.skipped.push(expected.name);
    }
    const expectedNames = target.fields.map((field) => field.name);
    const actualNames = initial.fields.map((field) => field.field_name);
    if (JSON.stringify(actualNames) !== JSON.stringify(expectedNames)) {
      throw new Error(`${target.label}: read-only field order or field set differs from the approved schema.`);
    }
    return report;
  }
  await updatePrimary(token, target, initial, apply, report);
  if (!apply) {
    const initialByName = fieldMap(initial.fields);
    const approvedNames = target.fields.map((field) => field.name);
    for (const expected of target.fields.slice(1)) {
      const existing = initialByName[expected.name];
      if (existing) {
        assertExistingField(existing, expected, formulaContext(target, initial.fields));
        if (optionExtensionNeeded(existing, expected)) {
          report.planned.push(`update ${expected.name} options`);
          continue;
        }
        report.skipped.push(expected.name);
        continue;
      }
      const expectedIndex = approvedNames.indexOf(expected.name);
      for (const dependency of expected.formulaDependencies || []) {
        const dependencyIndex = approvedNames.indexOf(dependency);
        if (dependencyIndex < 0 || dependencyIndex >= expectedIndex) {
          throw new Error(`${target.label}: formula dependency "${dependency}" is not defined before "${expected.name}" in the approved schema.`);
        }
      }
      report.planned.push(`create ${expected.name} (type ${expected.type})`);
    }
    return report;
  }
  const initialByName = fieldMap(initial.fields);
  const initialContext = formulaContext(target, initial.fields);
  for (const expected of target.fields.slice(1)) {
    if (initialByName[expected.name]) {
      assertExistingField(initialByName[expected.name], expected, initialContext);
      if (optionExtensionNeeded(initialByName[expected.name], expected)) {
        await ensureField(token, target, expected, apply, report);
        continue;
      }
      report.skipped.push(expected.name);
      continue;
    }
    await ensureField(token, target, expected, apply, report);
  }
  return report;
}

async function verifyTarget(token, target, initialRecordCount, pending) {
  const state = await freshMutationContext(token, target);
  if (state.records.length !== initialRecordCount) {
    throw new Error(`${target.label}: record count changed from ${initialRecordCount} to ${state.records.length}.`);
  }
  const pendingNames = new Set(pending.map((item) => item.name));
  const byName = fieldMap(state.fields);
  const context = formulaContext(target, state.fields);
  for (const expected of target.fields) {
    if (pendingNames.has(expected.name)) continue;
    const actual = byName[expected.name];
    if (!actual) throw new Error(`${target.label}: verification failed; missing "${expected.name}".`);
    assertExistingField(actual, expected, context, { allowOptionExtension: false });
  }
  const expectedNames = target.fields.filter((field) => !pendingNames.has(field.name)).map((field) => field.name);
  const actualNames = state.fields.map((field) => field.field_name);
  if (JSON.stringify(actualNames) !== JSON.stringify(expectedNames)) {
    throw new Error(`${target.label}: final field order or field set does not match the approved schema.`);
  }
  return { finalFields: state.fields.length, finalRecords: state.records.length, verified: expectedNames.length, fieldNames: actualNames };
}

async function main() {
  const { apply, targetKey } = parseArgs(process.argv);
  const selectedTargets = targetKey ? TARGETS.filter((target) => target.key === targetKey) : TARGETS;
  if (!selectedTargets.length) throw new Error(`Unknown schema target "${targetKey}".`);
  const token = await getTenantToken();
  const tables = await listAll(token, tablesPath());
  const initialStates = {};
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Base: ${APP_TOKEN}`);
  for (const target of selectedTargets) {
    const state = await inspectTarget(token, target, tables);
    initialStates[target.key] = state;
    console.log(`${target.label}: ${state.table.name} (${target.tableId}), view ${state.viewId || target.viewId}, ${state.fields.length} field(s), ${state.records.length} blank record(s)`);
  }

  const reports = [];
  for (const target of selectedTargets) {
    reports.push(await ensureTarget(token, target, initialStates[target.key], apply));
  }

  for (const report of reports) {
    console.log(`\n${report.label}`);
    console.log(`  planned: ${report.planned.length}`);
    console.log(`  created/renamed: ${report.created.length}`);
    console.log(`  updated: ${report.updated.length}`);
    console.log(`  already correct: ${report.skipped.length}`);
    console.log(`  formula pending: ${report.pending.length}`);
    for (const item of report.planned) console.log(`  - ${item}`);
    for (const item of report.pending) console.log(`  - PENDING ${item.name}: ${item.reason}`);
  }

  if (!apply) {
    console.log('\nDry run complete. No Feishu data was modified.');
    return;
  }

  for (let index = 0; index < selectedTargets.length; index += 1) {
    const target = selectedTargets[index];
    const report = reports[index];
    const verification = await verifyTarget(token, target, report.initialRecords, report.pending);
    console.log(`\nVERIFIED ${target.label}: ${verification.verified} approved field(s), ${verification.finalFields} total field(s), ${verification.finalRecords} unchanged blank record(s).`);
  }
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
