"use strict";

/**
 * 美德少年公开积分只读 API。
 * 仅通过 anonymous Publishable Key 读取 public schema 的白名单视图，
 * 不接触业务写表，也不接受任何写入参数。
 */
const ENV_ID = process.env.CLOUDBASE_ENV_ID || "meidewangzhan-d9gwzs9s17998d080";
const PUBLISHABLE_KEY = process.env.CLOUDBASE_PUBLISHABLE_KEY;
const REST_BASE = `https://${ENV_ID}.api.tcloudbasegateway.com/v1/rdb/rest`;

const ALLOWED_ORIGINS = new Set([
  "https://yansuansuansuan.github.io",
  "https://meidewangzhan-d9gwzs9s17998d080-1524367078.tcloudbaseapp.com",
  "https://meidewangzhan-d9gwzs9s17998d080-1524367078.ap-shanghai.app.tcloudbase.com",
  "http://localhost:80",
  "http://localhost:8080",
  "http://127.0.0.1:80",
  "http://127.0.0.1:8080",
]);

const RESOURCES = {
  children: { view: "md_public_children", order: "totalPoints.desc,name.asc" },
  activities: { view: "md_public_activities", order: "date.desc,activityId.asc" },
  records: { view: "md_public_records", order: "createdAt.desc,recordId.asc" },
};

function header(event, name) {
  const headers = event && event.headers ? event.headers : {};
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : "";
}

function corsOrigin(event) {
  const origin = header(event, "origin");
  return origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://yansuansuansuan.github.io";
}

function jsonResponse(statusCode, payload, event) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": corsOrigin(event),
      "Access-Control-Allow-Methods": "GET,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "Cache-Control": "no-store",
      "Vary": "Origin",
    },
    body: JSON.stringify(payload),
  };
}

function requestPath(event) {
  const raw = (event && (event.path || event.url || event.rawPath)) || "/public-api";
  try {
    return new URL(raw, "http://localhost").pathname;
  } catch (_) {
    return String(raw).split("?")[0];
  }
}

function queryOf(event) {
  const query = (event && (event.queryStringParameters || event.queryString)) || {};
  if (typeof query === "string") {
    const params = new URLSearchParams(query);
    return Object.fromEntries(params.entries());
  }
  return query;
}

async function fetchView(resource, childId) {
  if (!PUBLISHABLE_KEY) throw new Error("CLOUDBASE_PUBLISHABLE_KEY is not configured");
  const config = RESOURCES[resource];
  const url = new URL(`${REST_BASE}/${config.view}`);
  url.searchParams.set("select", "*");
  url.searchParams.set("order", config.order);
  url.searchParams.set("limit", "1000");
  if (resource === "records" && childId) url.searchParams.set("childId", `eq.${childId}`);
  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${PUBLISHABLE_KEY}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Public view ${resource} failed: HTTP ${response.status} ${text.slice(0, 200)}`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error(`Public view ${resource} returned a non-array`);
  return rows;
}

function paged(rows, query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(query.pageSize, 10) || 100));
  const start = (page - 1) * pageSize;
  return {
    code: 0,
    data: rows.slice(start, start + pageSize),
    total: rows.length,
    hasMore: start + pageSize < rows.length,
    lastUpdatedAt: Date.now(),
  };
}

exports.main = async (event = {}) => {
  const method = String(event.httpMethod || event.method || "GET").toUpperCase();
  if (method === "OPTIONS") return jsonResponse(204, {}, event);
  if (method !== "GET") return jsonResponse(405, { code: 405, message: "只读接口仅支持 GET" }, event);

  try {
    const path = requestPath(event).replace(/\/+$/, "");
    const resource = path.split("/").filter(Boolean).pop();
    const query = queryOf(event);

    if (!resource || resource === "public-api") {
      const [children, activities, records] = await Promise.all([
        fetchView("children"), fetchView("activities"), fetchView("records"),
      ]);
      return jsonResponse(200, {
        code: 0,
        service: "meide-points-public-api",
        lastUpdatedAt: Date.now(),
        totals: { children: children.length, activities: activities.length, records: records.length },
        endpoints: {
          children: "/public-api/children?page=1&pageSize=100",
          activities: "/public-api/activities?page=1&pageSize=100",
          records: "/public-api/records?page=1&pageSize=100&childId=可选",
        },
        notice: "只读接口：仅含公开积分数据；测试数据与内部字段已排除",
      }, event);
    }

    if (!RESOURCES[resource]) {
      return jsonResponse(404, { code: 404, message: "接口不存在" }, event);
    }
    const rows = await fetchView(resource, query.childId);
    return jsonResponse(200, paged(rows, query), event);
  } catch (error) {
    console.error("[meide-public-api]", error && error.message ? error.message : error);
    return jsonResponse(502, { code: 502, message: "公开积分服务暂时不可用，请稍后重试" }, event);
  }
};

// CloudBase HTTP 云函数以 Web 服务方式运行，必须监听 9000 端口。
if (require.main === module) {
  const http = require("node:http");
  const port = Number(process.env.PORT || 9000);
  http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const event = {
        httpMethod: req.method || "GET",
        path: url.pathname,
        queryStringParameters: Object.fromEntries(url.searchParams.entries()),
        headers: req.headers,
        body: Buffer.concat(chunks).toString("utf-8") || null,
      };
      const result = await exports.main(event);
      res.writeHead(result.statusCode || 200, result.headers || {});
      res.end(result.body || "");
    } catch (error) {
      console.error("[meide-public-api] unhandled", error);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ code: 500, message: "服务内部错误" }));
    }
  }).listen(port, "0.0.0.0", () => {
    console.log(`Meide public API listening on 0.0.0.0:${port}`);
  });
}
