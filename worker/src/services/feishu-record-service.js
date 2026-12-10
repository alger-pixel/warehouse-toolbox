const API_ROOT = "https://open.feishu.cn/open-apis/bitable/v1";

export class FeishuRecordError extends Error {
  constructor(operation, feishuCode, httpStatus, errorType = "FEISHU_API_ERROR") {
    super(`Feishu ${operation} failed`);
    this.name = "FeishuRecordError";
    this.operation = operation;
    // Retain only numeric API codes or our fixed local codes, never upstream text.
    this.feishuCode = Number.isSafeInteger(feishuCode) ? feishuCode
      : typeof feishuCode === 'string' && /^\d{1,12}$/.test(feishuCode) ? Number(feishuCode)
      : ['NETWORK_ERROR', 'RESPONSE_PARSE_ERROR'].includes(feishuCode) ? feishuCode : 'UNKNOWN';
    if (Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599) this.httpStatus = httpStatus;
    this.errorType = ['FEISHU_API_ERROR', 'NETWORK_ERROR', 'RESPONSE_PARSE_ERROR'].includes(errorType) ? errorType : 'FEISHU_API_ERROR';
  }
}

export function createFeishuRecordService(authService, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  async function request(url, init, operation) {
    const token = await authService.getTenantAccessToken();
    let response; let payload;
    try { response = await fetchImpl(url, { ...init, headers: { "Content-Type": "application/json; charset=utf-8", Authorization: `Bearer ${token}`, ...(init.headers || {}) } }); }
    catch (error) { throw new FeishuRecordError(operation, "NETWORK_ERROR", undefined, "NETWORK_ERROR"); }
    try { payload = await response.json(); }
    catch (error) { throw new FeishuRecordError(operation, "RESPONSE_PARSE_ERROR", response.status, "RESPONSE_PARSE_ERROR"); }
    if (!response.ok || !payload || payload.code !== 0) throw new FeishuRecordError(operation, payload && payload.code, response.status);
    return payload.data || {};
  }

  return {
    async createTable({ appToken, name, defaultViewName = 'Grid', fields = [] }) {
      const data = await request(`${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables`, { method:'POST', body:JSON.stringify({ table:{ name, default_view_name:defaultViewName, fields } }) }, 'table creation');
      return {table_id:data.table_id,default_view_id:data.default_view_id,field_id_list:data.field_id_list||[]};
    },
    async listTables({ appToken }) {
      const tables = []; let pageToken = "";
      do {
        const query = new URLSearchParams({ page_size: "100" }); if (pageToken) query.set("page_token", pageToken);
        const data = await request(`${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables?${query}`, { method: "GET" }, "table list");
        tables.push(...(data.items || [])); pageToken = data.has_more && data.page_token ? String(data.page_token) : "";
      } while (pageToken);
      return tables;
    },
    async listRecords({ appToken, tableId, fieldNames = [], maxRecords = Infinity }) {
      const records = []; let pageToken = "";
      do {
        const query = new URLSearchParams({ page_size: "500" });
        // fieldNames is optional so lookup can safely discover records while
        // PACKAGE CLASS field titles are being verified.
        if (fieldNames.length) query.set("field_names", JSON.stringify(fieldNames));
        if (pageToken) query.set("page_token", pageToken);
        const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records?${query}`;
        const data = await request(url, { method: "GET" }, "record list");
        records.push(...(Array.isArray(data.items) ? data.items : [])); pageToken = data.has_more && data.page_token ? String(data.page_token) : "";
      } while (pageToken && records.length < maxRecords);
      return records.slice(0, maxRecords);
    },
    async listRecordsPage({ appToken, tableId, pageSize = 500, pageToken = '', fieldNames = [], automaticFields = true }) {
      const query = new URLSearchParams({ page_size: String(Math.min(500, Math.max(1, pageSize))), automatic_fields: String(Boolean(automaticFields)) });
      if (fieldNames.length) query.set('field_names', JSON.stringify(fieldNames)); if (pageToken) query.set('page_token', pageToken);
      const data = await request(`${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records?${query}`, { method: 'GET' }, 'record page list');
      return { items: Array.isArray(data.items) ? data.items : [], hasMore: Boolean(data.has_more), pageToken: data.page_token || '' };
    },
    async listFields({ appToken, tableId }) {
      const fields = []; let pageToken = "";
      do {
        const query = new URLSearchParams({ page_size: "100" }); if (pageToken) query.set("page_token", pageToken);
        const data = await request(`${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/fields?${query}`, { method: "GET" }, "field list");
        fields.push(...(data.items || [])); pageToken = data.has_more && data.page_token ? String(data.page_token) : "";
      } while (pageToken);
      return fields;
    },
    async searchRecords({ appToken, tableId, pageSize = 25, pageToken = '', fieldNames = [], filter, sort = [] }) {
      const query = new URLSearchParams({ page_size: String(pageSize) });
      if (pageToken) query.set('page_token', pageToken);
      const body = { ...(fieldNames.length ? { field_names: fieldNames } : {}), ...(filter ? { filter } : {}), ...(sort.length ? { sort } : {}), automatic_fields: false };
      const data = await request(`${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/search?${query}`, { method: 'POST', body: JSON.stringify(body) }, 'record search');
      return { items: Array.isArray(data.items) ? data.items : [], hasMore: Boolean(data.has_more), pageToken: data.page_token || '' };
    },
    async createField({ appToken, tableId, field }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/fields`;
      const data = await request(url, { method: "POST", body: JSON.stringify(field) }, "field creation");
      return data.field || {};
    },
    async updateField({ appToken, tableId, fieldId, field }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/fields/${encodeURIComponent(fieldId)}`;
      const data = await request(url, { method: 'PUT', body: JSON.stringify(field) }, 'field update');
      return data.field || {};
    },
    async createRecord({ appToken, tableId, fields }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records`;
      const data = await request(url, { method: "POST", body: JSON.stringify({ fields }) }, "record creation");
      return data.record || {};
    },
    async createRecords({ appToken, tableId, records }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/batch_create`;
      const data = await request(url, { method: "POST", body: JSON.stringify({ records }) }, "record batch creation");
      return Array.isArray(data.records) ? data.records : [];
    },
    async getRecord({ appToken, tableId, recordId }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/${encodeURIComponent(recordId)}`;
      const data = await request(url, { method: "GET" }, "record retrieval");
      return data.record || {};
    },
    async updateRecord({ appToken, tableId, recordId, fields }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/${encodeURIComponent(recordId)}`;
      const data = await request(url, { method: "PUT", body: JSON.stringify({ fields }) }, "record update");
      return data.record || {};
    },
    async updateRecords({ appToken, tableId, records }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/batch_update`;
      const data = await request(url, { method: "POST", body: JSON.stringify({ records }) }, "record batch update");
      return Array.isArray(data.records) ? data.records : [];
    },
    async deleteRecord({ appToken, tableId, recordId }) {
      const url = `${API_ROOT}/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/${encodeURIComponent(recordId)}`;
      await request(url, { method: "DELETE" }, "record deletion");
      return { recordId };
    }
  };
}
