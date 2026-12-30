var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/utils/cloud.js
import { createWorkBuddyCloud } from "@tencent-ai/workbuddy-cloud-sdk";
var publicConfig, cloud, STATE_TABLE, STATE_ROW_ID;
var init_cloud = __esm({
  "src/utils/cloud.js"() {
    publicConfig = {
      endpoint: "https://xinghe-erp-inventory.app.workbuddy.host",
      oauthRelayBaseUrl: "https://www.workbuddy.cn/v2/as/genie-baas/oauth",
      publishableKey: "wbpk_Tlsb0Vx5aYvaeeh8UjNt2b_ZwNeVd7VqOctQzG4xIO07XY47cZ6ekWM"
    };
    cloud = createWorkBuddyCloud(publicConfig);
    STATE_TABLE = "erp_state";
    STATE_ROW_ID = 1;
  }
});

// src/utils/cloudSync.js
var cloudSync_exports = {};
__export(cloudSync_exports, {
  getCloudSession: () => getCloudSession,
  handleCloudCallback: () => handleCloudCallback,
  readCloudState: () => readCloudState,
  signInWithWorkBuddy: () => signInWithWorkBuddy,
  signOutCloud: () => signOutCloud,
  writeCloudState: () => writeCloudState
});
async function getCloudSession() {
  const { data: session, error } = await cloud.auth.getSession();
  if (error || !session) return null;
  return session;
}
async function handleCloudCallback() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("code") && !url.searchParams.has("error")) return null;
  const provider = url.searchParams.get("provider");
  if (provider !== "workbuddy") {
    throw new Error("\u6388\u6743\u56DE\u8C03\u7F3A\u5C11\u6709\u6548\u7684\u767B\u5F55\u65B9\u5F0F\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55\u3002");
  }
  const { data: session, error } = await cloud.auth.handleWorkBuddyCallback();
  if (error) throw new Error(error.message || "\u4E91\u7AEF\u767B\u5F55\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
  for (const key of ["code", "state", "provider"]) url.searchParams.delete(key);
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  return session;
}
async function signInWithWorkBuddy() {
  const back = new URL(window.location.href);
  back.pathname = "/";
  for (const key of ["code", "state", "provider"]) back.searchParams.delete(key);
  const { data, error } = await cloud.auth.signInWithOAuth({
    provider: "workbuddy",
    redirectTo: back.toString()
  });
  if (error) throw new Error(error.message || "\u65E0\u6CD5\u53D1\u8D77 WorkBuddy \u767B\u5F55");
  window.location.assign(data.url);
}
async function signOutCloud() {
  await cloud.auth.signOut();
}
async function readCloudState() {
  const { data, error } = await cloud.database.from(STATE_TABLE).select("*").eq("id", STATE_ROW_ID).maybeSingle();
  if (error) throw new Error(error.message || "\u4E91\u7AEF\u6570\u636E\u8BFB\u53D6\u5931\u8D25");
  return data;
}
async function writeCloudState({ snapshot, rev, updatedBy }) {
  const nextRev = Number(rev || 0) + 1;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { data, error } = await cloud.database.from(STATE_TABLE).update({ snapshot, rev: nextRev, updated_by: updatedBy || null, updated_at: now }).eq("id", STATE_ROW_ID).eq("rev", rev).select();
  if (error) throw new Error(error.message || "\u4E91\u7AEF\u5199\u5165\u5931\u8D25");
  if (Array.isArray(data) && data.length > 0) return data[0];
  const current = await readCloudState();
  if (!current) {
    const inserted = await cloud.database.from(STATE_TABLE).insert({ id: STATE_ROW_ID, snapshot, rev: nextRev, updated_by: updatedBy || null, updated_at: now }).select();
    if (inserted.error) throw new Error(inserted.error.message || "\u4E91\u7AEF\u521D\u59CB\u5316\u5931\u8D25");
    return inserted.data?.[0] || { id: STATE_ROW_ID, rev: nextRev, snapshot };
  }
  return null;
}
var init_cloudSync = __esm({
  "src/utils/cloudSync.js"() {
    init_cloud();
  }
});

// src/stores/erp.js
import { defineStore } from "pinia";
import { ElMessage } from "element-plus";

// src/mock/seed.js
var products = [
  { id: "KP-C01", name: "\u5B66\u751F\u751F\u7269\u663E\u5FAE\u955C", category: "\u79D1\u666E\u5668\u6750/\u5149\u5B66\u4EEA\u5668", price: 760, unit: "\u53F0", safety: 10, weight: 18, image: "\u{1F52C}" },
  { id: "KP-D140", name: "\u5929\u6587\u89C2\u6D4B\u671B\u8FDC\u955C 1.4m", category: "\u79D1\u666E\u6D3B\u52A8/\u5C55\u9648\u7269\u8D44", price: 1450, unit: "\u53F0", safety: 5, weight: 42, image: "\u{1F52D}" },
  { id: "KP-K03", name: "\u6298\u53E0\u79D1\u666E\u5C55\u67B6", category: "\u79D1\u666E\u6D3B\u52A8/\u5C55\u9648\u7269\u8D44", price: 380, unit: "\u5957", safety: 8, weight: 24, image: "\u{1FAA7}" },
  { id: "KP-M360", name: "\u79FB\u52A8\u5F0F\u79D1\u666E\u4F53\u9A8C\u8231 3.6m", category: "\u79D1\u666E\u6D3B\u52A8/\u5927\u4EF6\u8BBE\u5907", price: 6800, unit: "\u5957", safety: 1, weight: 120, image: "\u{1F680}" },
  { id: "KP-P04", name: "\u56DB\u4EBA\u4F4D\u79D1\u666E\u5B9E\u9A8C\u53F0", category: "\u79D1\u666E\u6D3B\u52A8/\u4E92\u52A8\u88C5\u7F6E", price: 2100, unit: "\u5957", safety: 2, weight: 65, image: "\u{1F9EA}" },
  { id: "KP-A02", name: "\u673A\u5668\u4EBA\u5957\u4EF6\u63A7\u5236\u76D2", category: "\u79D1\u666E\u5668\u6750/\u914D\u4EF6\u8017\u6750", price: 260, unit: "\u4E2A", safety: 15, weight: 6, image: "\u{1F916}" },
  { id: "KP-T01", name: "\u79D1\u666E\u6D3B\u52A8\u8017\u6750\u5305", category: "\u79D1\u666E\u5668\u6750/\u914D\u4EF6\u8017\u6750", price: 32, unit: "\u5305", safety: 50, weight: 2, image: "\u{1F4E6}" }
];
var suppliers = [
  { id: "S001", name: "\u5317\u4EAC\u661F\u4EEA\u5149\u5B66\u4EEA\u5668\u5382", contact: "\u738B\u7ECF\u7406", phone: "010-5228 1200", code: "XY" },
  { id: "S002", name: "\u5357\u4EAC\u79D1\u5C55\u79D1\u666E\u8BBE\u5907\u6709\u9650\u516C\u53F8", contact: "\u674E\u7ECF\u7406", phone: "025-6655 3300", code: "KZ" }
];
var customers = [
  { id: "C001", name: "\u5317\u4EAC\u5E02\u79D1\u5B66\u6280\u672F\u9986", contact: "\u5C55\u6559\u90E8\xB7\u8D75\u4E3B\u4EFB", phone: "010-6890 3311", address: "\u5317\u4EAC\u79D1\u6280\u9986\u5C55\u6559\u4E2D\u5FC3" },
  { id: "C002", name: "\u4E0A\u6D77\u9752\u5C11\u5E74\u79D1\u666E\u6D3B\u52A8\u4E2D\u5FC3", contact: "\u6D3B\u52A8\u90E8\xB7\u94B1\u8001\u5E08", phone: "021-6322 8080", address: "\u6D66\u4E1C\u79D1\u666E\u6D3B\u52A8\u56ED\u533A" },
  { id: "C003", name: "\u5E7F\u5DDE\u79D1\u666E\u6D3B\u52A8\u57FA\u5730", contact: "\u8FD0\u8425\u5904\xB7\u5B59\u4E3B\u4EFB", phone: "020-6660 7788", address: "\u9EC4\u57D4\u79D1\u666E\u57FA\u5730" }
];
var warehouses = [
  { code: "BJ", name: "\u5317\u4EAC\u79D1\u666E\u5668\u6750\u4E3B\u4ED3", address: "\u661F\u6CB3\u79D1\u666E\xB7\u5317\u4EAC\u4EA6\u5E84\u79D1\u666E\u5668\u6750\u4E2D\u5FC3\u4ED3\uFF08\u79D1\u521B\u5927\u90531288\u53F7\uFF09", inboundSteps: 2, outboundSteps: 3, supplyFrom: null, color: "#1677ff" },
  { code: "SH", name: "\u4E0A\u6D77\u79D1\u666E\u6D3B\u52A8\u5206\u4ED3", address: "\u4E0A\u6D77\u95F5\u884C\u533A\u7533\u957F\u8DEF\uFF08\u79D1\u666E\u6D3B\u52A8\u7269\u8D44\u524D\u7F6E\u4ED3\uFF09", inboundSteps: 1, outboundSteps: 1, supplyFrom: null, color: "#52c41a" },
  { code: "GZ", name: "\u5E7F\u5DDE\u79D1\u666E\u57FA\u5730\u4ED3", address: "\u5E7F\u5DDE\u9EC4\u57D4\u533A\u79D1\u5B66\u5927\u9053\uFF08\u534E\u5357\u79D1\u666E\u6D3B\u52A8\u57FA\u5730\u4ED3\uFF09", inboundSteps: 1, outboundSteps: 1, supplyFrom: "BJ", color: "#fa8c16" }
];
var locations = [
  // 北京科普器材主仓
  { id: "BJ/\u5E93\u5B58", name: "BJ/\u5E93\u5B58", warehouse: "BJ", type: "\u865A\u62DF", parent: null, storageCategory: "", barcode: "" },
  { id: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", name: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", warehouse: "BJ", type: "\u865A\u62DF", parent: "BJ/\u5E93\u5B58", storageCategory: "", barcode: "" },
  { id: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-01", name: "BJ/\u5E93\u5B58/A-01", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", storageCategory: "\u5149\u5B66\u4EEA\u5668\u8D27\u67B6\u4F4D", barcode: "BJ-A-01" },
  { id: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-02", name: "BJ/\u5E93\u5B58/A-02", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", storageCategory: "\u5149\u5B66\u4EEA\u5668\u8D27\u67B6\u4F4D", barcode: "BJ-A-02" },
  { id: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-03", name: "BJ/\u5E93\u5B58/A-03", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", storageCategory: "\u5149\u5B66\u4EEA\u5668\u8D27\u67B6\u4F4D", barcode: "BJ-A-03" },
  { id: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", name: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", warehouse: "BJ", type: "\u865A\u62DF", parent: "BJ/\u5E93\u5B58", storageCategory: "", barcode: "" },
  { id: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8/B-01", name: "BJ/\u5E93\u5B58/B-01", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", storageCategory: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", barcode: "BJ-B-01" },
  { id: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8/B-02", name: "BJ/\u5E93\u5B58/B-02", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", storageCategory: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", barcode: "BJ-B-02" },
  { id: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8/B-03", name: "BJ/\u5E93\u5B58/B-03", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", storageCategory: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", barcode: "BJ-B-03" },
  { id: "BJ/\u5E93\u5B58/C\u533A-\u5927\u4EF6\u8BBE\u5907", name: "BJ/\u5E93\u5B58/C\u533A-\u5927\u4EF6\u8BBE\u5907", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58", storageCategory: "\u5927\u4EF6\u8BBE\u5907\u4F4D", barcode: "BJ-C" },
  { id: "BJ/\u5E93\u5B58/D\u533A-\u914D\u4EF6\u8017\u6750", name: "BJ/\u5E93\u5B58/D\u533A-\u914D\u4EF6\u8017\u6750", warehouse: "BJ", type: "\u5185\u90E8", parent: "BJ/\u5E93\u5B58", storageCategory: "\u914D\u4EF6\u8017\u6750\u4F4D", barcode: "BJ-D" },
  { id: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", name: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", warehouse: "BJ", type: "\u6536\u8D27\u8D28\u68C0", parent: null, storageCategory: "", barcode: "BJ-IN" },
  { id: "BJ/\u6253\u5305\u533A", name: "BJ/\u6253\u5305\u533A", warehouse: "BJ", type: "\u6253\u5305", parent: null, storageCategory: "", barcode: "BJ-PACK" },
  { id: "BJ/\u51FA\u8D27\u533A", name: "BJ/\u51FA\u8D27\u533A", warehouse: "BJ", type: "\u51FA\u8D27", parent: null, storageCategory: "", barcode: "BJ-OUT" },
  // 上海科普活动分仓
  { id: "SH/\u5E93\u5B58", name: "SH/\u5E93\u5B58", warehouse: "SH", type: "\u5185\u90E8", parent: null, storageCategory: "", barcode: "SH-STOCK" },
  { id: "SH/\u8FDB\u8D27", name: "SH/\u8FDB\u8D27", warehouse: "SH", type: "\u6536\u8D27\u8D28\u68C0", parent: null, storageCategory: "", barcode: "SH-IN" },
  // 广州科普基地仓
  { id: "GZ/\u5E93\u5B58", name: "GZ/\u5E93\u5B58", warehouse: "GZ", type: "\u5185\u90E8", parent: null, storageCategory: "", barcode: "GZ-STOCK" },
  { id: "GZ/\u8FDB\u8D27", name: "GZ/\u8FDB\u8D27", warehouse: "GZ", type: "\u6536\u8D27\u8D28\u68C0", parent: null, storageCategory: "", barcode: "GZ-IN" },
  // 中转与虚拟位置
  { id: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", name: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C\uFF08\u5728\u9014\uFF09", warehouse: "", type: "\u4E2D\u8F6C", parent: null, storageCategory: "", barcode: "" },
  { id: "\u4F9B\u5E94\u5546", name: "\u4F9B\u5E94\u5546", warehouse: "", type: "\u4F9B\u5E94\u5546", parent: null, storageCategory: "", barcode: "" },
  { id: "\u5BA2\u6237", name: "\u5BA2\u6237", warehouse: "", type: "\u5BA2\u6237", parent: null, storageCategory: "", barcode: "" },
  { id: "\u5E93\u5B58\u635F\u5931", name: "\u5E93\u5B58\u635F\u5931", warehouse: "", type: "\u5E93\u5B58\u635F\u5931", parent: null, storageCategory: "", barcode: "" }
];
var storageCategories = [
  { id: "SC01", name: "\u5149\u5B66\u4EEA\u5668\u8D27\u67B6\u4F4D", maxWeight: 600, allowNew: "\u5141\u8BB8\u6DF7\u653E", capacity: { "KP-C01": 24 }, note: "\u663E\u5FAE\u955C\u6BCF\u683C\u6700\u591A24\u53F0" },
  { id: "SC02", name: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", maxWeight: 900, allowNew: "\u4F4D\u7F6E\u5185\u4EA7\u54C1\u76F8\u540C\u65F6", capacity: { "KP-K03": 12 }, note: "\u6298\u53E0\u79D1\u666E\u5C55\u67B6\u6BCF\u683C\u6700\u591A12\u5957" },
  { id: "SC03", name: "\u5927\u4EF6\u8BBE\u5907\u4F4D", maxWeight: 1500, allowNew: "\u4F4D\u7F6E\u4E3A\u7A7A\u65F6", capacity: { "KP-M360": 6, "KP-P04": 12 }, note: "\u6309\u8BBE\u5907\u6258\u76D8\u627F\u91CD\uFF0C\u4E0D\u6DF7\u653E\uFF1B\u4F53\u9A8C\u8231\u6700\u591A6\u5957\u3001\u5B9E\u9A8C\u53F0\u6700\u591A12\u5957" },
  { id: "SC04", name: "\u914D\u4EF6\u8017\u6750\u4F4D", maxWeight: 600, allowNew: "\u5141\u8BB8\u6DF7\u653E", capacity: { "KP-A02": 120, "KP-T01": 200 }, note: "\u6309\u8D27\u67B6\u627F\u91CD\u8BBE\u7F6E\uFF1B\u5141\u8BB8\u540C\u7C7B\u8017\u6750\u6DF7\u653E\uFF1B\u63A7\u5236\u76D2\u6700\u591A120\u4E2A\u3001\u8017\u6750\u5305\u6700\u591A200\u5305" }
];
var putawayRules = [
  { id: "R01", category: "\u79D1\u666E\u5668\u6750/\u5149\u5B66\u4EEA\u5668", storageTo: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6", subLocation: "\u6700\u8FD1\u4F4D\u7F6E", storageCategory: "\u5149\u5B66\u4EEA\u5668\u8D27\u67B6\u4F4D", priority: 1 },
  { id: "R02", category: "\u79D1\u666E\u6D3B\u52A8/\u5C55\u9648\u7269\u8D44", storageTo: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", subLocation: "\u6700\u8FD1\u4F4D\u7F6E", storageCategory: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", priority: 2 },
  { id: "R03", category: "\u79D1\u666E\u6D3B\u52A8/\u4E92\u52A8\u88C5\u7F6E", storageTo: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8", subLocation: "\u6700\u8FD1\u4F4D\u7F6E", storageCategory: "\u6D3B\u52A8\u7269\u8D44\u6258\u76D8\u4F4D", priority: 3 },
  { id: "R04", category: "\u79D1\u666E\u6D3B\u52A8/\u5927\u4EF6\u8BBE\u5907", storageTo: "BJ/\u5E93\u5B58/C\u533A-\u5927\u4EF6\u8BBE\u5907", subLocation: "\u5426", storageCategory: "\u5927\u4EF6\u8BBE\u5907\u4F4D", priority: 4 },
  { id: "R05", category: "\u79D1\u666E\u5668\u6750/\u914D\u4EF6\u8017\u6750", storageTo: "BJ/\u5E93\u5B58/D\u533A-\u914D\u4EF6\u8017\u6750", subLocation: "\u5426", storageCategory: "\u914D\u4EF6\u8017\u6750\u4F4D", priority: 5 }
];
var deliveryRoutes = [
  { code: "three_step", name: "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09", steps: 3, priority: 50, desc: "BJ \u4E3B\u4ED3\u9ED8\u8BA4\uFF1A\u5E93\u5B58 \u2192 \u6253\u5305\u533A \u2192 \u51FA\u8D27\u533A \u2192 \u5BA2\u6237" },
  { code: "one_step", name: "\u4E00\u6B65\u53D1\u8D27\uFF08\u76F4\u63A5\u4EA4\u8D27\uFF09", steps: 1, priority: 50, desc: "SH/GZ \u5206\u4ED3\u9ED8\u8BA4\uFF1A\u5E93\u5B58 \u2192 \u5BA2\u6237\uFF0C\u4E00\u5F20\u4EA4\u8D27\u5355\u5B8C\u6210" },
  { code: "bulk_direct", name: "\u5927\u4EF6\u76F4\u53D1\uFF08\u4E00\u6B65\u51FA\u5E93\uFF09", steps: 1, priority: 20, categories: ["\u79D1\u666E\u6D3B\u52A8/\u5927\u4EF6\u8BBE\u5907"], products: ["KP-M360"], desc: "P3 \u7B2C 5 \u7AE0\uFF1A\u5927\u4EF6\u4E0D\u8FDB\u6253\u5305\u533A\uFF0C\u4EA4\u8D27\u5355\u76F4\u63A5\u4ECE\u5E93\u5B58 \u2192 \u5BA2\u6237\uFF1B\u53EF\u6302\u4EA7\u54C1\u7C7B\u522B/\u4EA7\u54C1/\u8BA2\u5355\u884C" }
];
var removalStrategies = [
  { key: "fifo", name: "\u5148\u8FDB\u5148\u51FA\uFF08FIFO\uFF09", desc: "\u6309\u5165\u5E93\u6279\u6B21\u4ECE\u65E9\u5230\u665A\u53D6\u8D27\uFF0C\u9ED8\u8BA4\u7B56\u7565" },
  { key: "lifo", name: "\u540E\u8FDB\u5148\u51FA\uFF08LIFO\uFF09", desc: "\u6309\u5165\u5E93\u6279\u6B21\u4ECE\u665A\u5230\u65E9\u53D6\u8D27" },
  { key: "location", name: "\u6700\u8FD1\u4F4D\u7F6E", desc: "\u6309\u5E93\u4F4D\u5B8C\u6574\u540D\u79F0\u6392\u5E8F\u53D6\u8D27" }
];
var initialStocks = [
  { productId: "KP-C01", locationId: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-01", qty: 24, batch: "2026-10-16" },
  { productId: "KP-C01", locationId: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-02", qty: 6, batch: "2026-10-16" },
  { productId: "KP-K03", locationId: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8/B-01", qty: 10, batch: "2026-10-16" },
  { productId: "KP-D140", locationId: "BJ/\u5E93\u5B58/B\u533A-\u6D3B\u52A8\u7269\u8D44\u6258\u76D8/B-03", qty: 12, batch: "2026-10-16" },
  { productId: "KP-M360", locationId: "BJ/\u5E93\u5B58/C\u533A-\u5927\u4EF6\u8BBE\u5907", qty: 3, batch: "2026-10-16" },
  { productId: "KP-P04", locationId: "BJ/\u5E93\u5B58/C\u533A-\u5927\u4EF6\u8BBE\u5907", qty: 8, batch: "2026-10-16" },
  { productId: "KP-A02", locationId: "BJ/\u5E93\u5B58/D\u533A-\u914D\u4EF6\u8017\u6750", qty: 40, batch: "2026-10-16" },
  { productId: "KP-T01", locationId: "BJ/\u5E93\u5B58/D\u533A-\u914D\u4EF6\u8017\u6750", qty: 60, batch: "2026-10-16" },
  // 广州科普基地仓期初
  { productId: "KP-C01", locationId: "GZ/\u5E93\u5B58", qty: 18, batch: "2026-10-16" }
];
var initialPurchases = [
  {
    id: "P00021",
    supplierId: "S001",
    warehouse: "BJ",
    date: "2026-10-16",
    status: "returned",
    note: "\u661F\u4EEA\u5149\u5B66\u5230\u8D27\uFF0C\u4E24\u6B65\u6536\u8D27\u5DF2\u5B8C\u6210\uFF0C\u8D28\u68C0\u4E0D\u5408\u683C\u9000\u8D27 2 \u53F0",
    supplierDoc: "XY-2610-077",
    lines: [
      { productId: "KP-C01", qty: 30, orderedQty: 30, receivedQty: 30, returnedQty: 2, closedQty: 0, price: 760 },
      { productId: "KP-K03", qty: 20, orderedQty: 20, receivedQty: 20, returnedQty: 0, closedQty: 0, price: 380 },
      { productId: "KP-D140", qty: 10, orderedQty: 10, receivedQty: 10, returnedQty: 0, closedQty: 0, price: 1450 },
      { productId: "KP-T01", qty: 50, orderedQty: 50, receivedQty: 50, returnedQty: 0, closedQty: 0, price: 32 }
    ]
  }
];
var initialSales = [
  {
    id: "S00036",
    customerId: "C001",
    warehouse: "BJ",
    date: "2026-10-20",
    status: "delivered",
    note: "\u5317\u4EAC\u79D1\u6280\u9986\u79D1\u666E\u6D3B\u52A8\u7269\u8D44\uFF0C\u4E09\u6B65\u53D1\u8D27\u5DF2\u4EA4\u4ED8",
    customerDoc: "KJG-PO-26102",
    lines: [
      { productId: "KP-C01", qty: 20, price: 760 },
      { productId: "KP-K03", qty: 8, price: 380 },
      { productId: "KP-D140", qty: 8, price: 1450 },
      { productId: "KP-A02", qty: 16, price: 260 }
    ]
  }
];
var initialTransfers = [
  { id: "BJ/IN/00001", opType: "\u6536\u8D27", warehouse: "BJ", from: "\u4F9B\u5E94\u5546", to: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", sourceDoc: "P00021", status: "done", date: "2026-10-16", lines: [{ productId: "KP-C01", orderedQty: 30, receivedQty: 30, qty: 30 }, { productId: "KP-K03", orderedQty: 20, receivedQty: 20, qty: 20 }, { productId: "KP-D140", orderedQty: 10, receivedQty: 10, qty: 10 }, { productId: "KP-T01", orderedQty: 50, receivedQty: 50, qty: 50 }] },
  { id: "BJ/OUT/00001", opType: "\u4EA4\u8D27\u5355", warehouse: "BJ", from: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", to: "\u4F9B\u5E94\u5546", sourceDoc: "\u9000\u56DEBJ/IN/00001", status: "done", date: "2026-10-16", lines: [{ productId: "KP-C01", qty: 2 }], note: "\u8D28\u68C0\u4E0D\u5408\u683C\u9000\u4F9B\u5E94\u5546" },
  { id: "BJ/STOR/00001", opType: "\u4E0A\u67B6", warehouse: "BJ", from: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", to: "BJ/\u5E93\u5B58", sourceDoc: "BJ/IN/00001", status: "done", date: "2026-10-16", lines: [{ productId: "KP-C01", qty: 28 }, { productId: "KP-K03", qty: 20 }, { productId: "KP-D140", qty: 10 }, { productId: "KP-T01", qty: 50 }] },
  { id: "BJ/PICK/00001", opType: "\u62E3\u8D27", warehouse: "BJ", from: "BJ/\u5E93\u5B58", to: "BJ/\u6253\u5305\u533A", sourceDoc: "S00036", status: "done", date: "2026-10-20", lines: [{ productId: "KP-C01", qty: 20 }, { productId: "KP-K03", qty: 8 }, { productId: "KP-D140", qty: 8 }, { productId: "KP-A02", qty: 16 }] },
  { id: "BJ/PACK/00001", opType: "\u6253\u5305", warehouse: "BJ", from: "BJ/\u6253\u5305\u533A", to: "BJ/\u51FA\u8D27\u533A", sourceDoc: "BJ/PICK/00001", status: "done", date: "2026-10-20", lines: [{ productId: "KP-C01", qty: 20 }, { productId: "KP-K03", qty: 8 }, { productId: "KP-D140", qty: 8 }, { productId: "KP-A02", qty: 16 }], packageId: "PACK0000002" },
  { id: "BJ/OUT/00002", opType: "\u4EA4\u8D27\u5355", warehouse: "BJ", from: "BJ/\u51FA\u8D27\u533A", to: "\u5BA2\u6237", sourceDoc: "S00036", status: "done", date: "2026-10-20", lines: [{ productId: "KP-C01", qty: 20 }, { productId: "KP-K03", qty: 8 }, { productId: "KP-D140", qty: 8 }, { productId: "KP-A02", qty: 16 }], packageId: "PACK0000002" }
];
var operationTypes = [
  { key: "receipt", name: "\u6536\u8D27", prefix: "IN", from: "\u4F9B\u5E94\u5546", to: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", returnType: "delivery", warehouse: "BJ" },
  { key: "putaway", name: "\u4E0A\u67B6", prefix: "STOR", from: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", to: "BJ/\u5E93\u5B58", warehouse: "BJ" },
  { key: "pick", name: "\u62E3\u8D27", prefix: "PICK", from: "BJ/\u5E93\u5B58", to: "BJ/\u6253\u5305\u533A", reservation: "\u786E\u8BA4\u65F6", warehouse: "BJ" },
  { key: "pack", name: "\u6253\u5305", prefix: "PACK", from: "BJ/\u6253\u5305\u533A", to: "BJ/\u51FA\u8D27\u533A", warehouse: "BJ" },
  { key: "delivery", name: "\u4EA4\u8D27\u5355", prefix: "OUT", from: "BJ/\u51FA\u8D27\u533A", to: "\u5BA2\u6237", returnType: "receipt", warehouse: "BJ" },
  { key: "internal", name: "\u5185\u90E8\u8C03\u62E8", prefix: "INT", from: "BJ/\u5E93\u5B58", to: "SH/\u5E93\u5B58", warehouse: "BJ" },
  { key: "replenish", name: "\u8865\u7ED9", prefix: "RPL", from: "BJ/\u5E93\u5B58", to: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", warehouse: "BJ" }
];
var roles = [
  { key: "stock", name: "\u5E93\u5B58", desc: "\u5EFA\u4ED3\u4E0E\u5E93\u4F4D\u89C4\u5212\u3001\u4E0A\u67B6\u89C4\u5219\u3001\u6536\u8D27\u4E0A\u67B6\u3001\u62E3\u8D27\u6253\u5305\u4EA4\u8D27\u3001\u8C03\u62E8\u4E0E\u5E93\u5B58\u62A5\u8868", icon: "Box", color: "#1677ff", person: "\u767D\u7487" },
  { key: "purchase", name: "\u91C7\u8D2D", desc: "\u79D1\u666E\u5668\u6750\u91C7\u8D2D\u8BA2\u5355\u3001\u4F9B\u5E94\u5546\u6863\u6848\u3001\u786E\u8BA4\u5230\u8D27\u4E0E\u91C7\u8D2D\u9000\u8D27", icon: "ShoppingCart", color: "#52c41a", person: "\u6797\u6167\u4EEA" },
  { key: "sale", name: "\u9500\u552E", desc: "\u79D1\u666E\u6D3B\u52A8\u7269\u8D44\u9886\u7528/\u9500\u552E\u8BA2\u5355\u3001\u5BA2\u6237\u6863\u6848\u3001\u4E09\u6B65\u53D1\u8D27\u4E0E\u5BA2\u6237\u9000\u8D27", icon: "TrendCharts", color: "#fa8c16", person: "\u59DA\u745C\u5DE7" },
  { key: "test", name: "\u5E94\u7528\u90E8\u7F72", desc: "\u8D1F\u8D23\u5168\u6D41\u7A0B\u81EA\u68C0\u3001\u72B6\u6001\u6821\u9A8C\u3001\u6570\u636E\u5907\u4EFD\u4E0E\u4E0A\u7EBF\u90E8\u7F72", icon: "Monitor", color: "#722ed1", person: "\u66FE\u5B50\u8431" }
];
var roleHome = {
  stock: "/warehouse",
  purchase: "/receiving",
  sale: "/sales-workbench",
  test: "/testdeploy"
};
var accounts = [
  { username: "stock", password: "123456", role: "stock", name: "\u767D\u7487\uFF08\u5E93\u5B58\uFF09" },
  { username: "purchase", password: "123456", role: "purchase", name: "\u6797\u6167\u4EEA\uFF08\u91C7\u8D2D\uFF09" },
  { username: "sale", password: "123456", role: "sale", name: "\u59DA\u745C\u5DE7\uFF08\u9500\u552E\uFF09" },
  { username: "test", password: "123456", role: "test", name: "\u66FE\u5B50\u8431\uFF08\u5E94\u7528\u90E8\u7F72\uFF09" }
];

// src/stores/erp.js
var STORAGE_KEY = "erp_inventory_db_v9";
var SESSION_KEY = "erp_current_user";
var APP_NAME = "\u661F\u6CB3\u79D1\u666E \xB7 \u79D1\u666E\u5668\u6750\u4E0E\u6D3B\u52A8\u7269\u8D44 ERP\uFF08\u591A\u4ED3\u591A\u6B65\uFF09";
var BUSINESS_BASE_DATE = "2026-10-23";
var TRANSFER_STATUS = {
  draft: "\u8349\u7A3F",
  waiting: "\u7B49\u5F85\u5176\u4ED6\u4F5C\u4E1A",
  pending: "\u6B63\u5728\u7B49\u5F85",
  ready: "\u5C31\u7EEA",
  done: "\u5DF2\u5B8C\u6210",
  cancel: "\u5DF2\u53D6\u6D88"
};
var PURCHASE_STATUS = {
  confirm: "\u5DF2\u786E\u8BA4",
  partial: "\u90E8\u5206\u6536\u8D27",
  returned: "\u5DF2\u9000\u8D27",
  done: "\u5DF2\u5B8C\u6210",
  closed: "\u5DF2\u5173\u95ED",
  cancel: "\u5DF2\u53D6\u6D88"
};
function deepClone(o) {
  return JSON.parse(JSON.stringify(o));
}
var CLOUD_PULL_INTERVAL = 5e3;
var cloudPullTimer = null;
var cloudPushTimer = null;
var lastCloudError = "";
function purchaseLineOpen(l) {
  const ordered = Number(l.orderedQty ?? l.qty ?? 0);
  const received = Number(l.receivedQty ?? ordered);
  const returned = Number(l.returnedQty || 0);
  const closed = Number(l.closedQty || 0);
  return Math.max(0, ordered - received + returned - closed);
}
function purchaseLinePrice(l, productMap) {
  return Number(l.price ?? productMap[l.productId]?.price ?? 0);
}
function purchaseLineIncoming(l) {
  const ordered = Number(l.orderedQty ?? l.qty ?? 0);
  const received = Number(l.receivedQty ?? ordered);
  const closed = Number(l.closedQty || 0);
  return Math.max(0, ordered - received - closed);
}
function matchPoLine(po, line, used = /* @__PURE__ */ new Set()) {
  const lines = po?.lines || [];
  const idx = Number(line.poLineIndex);
  if (Number.isInteger(idx) && idx >= 0 && idx < lines.length && lines[idx].productId === line.productId && !used.has(idx)) {
    used.add(idx);
    return lines[idx];
  }
  const found = lines.findIndex((x, i) => x.productId === line.productId && !used.has(i));
  if (found >= 0) {
    used.add(found);
    return lines[found];
  }
  return null;
}
function defaultDB() {
  return {
    stocks: deepClone(initialStocks),
    purchases: deepClone(initialPurchases),
    sales: deepClone(initialSales),
    transfers: deepClone(initialTransfers),
    moves: [
      { id: "MV00001", type: "in", productId: "KP-C01", qty: 30, locationId: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", from: "\u4F9B\u5E94\u5546", to: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", opType: "\u6536\u8D27", ref: "BJ/IN/00001", date: "2026-10-16", note: "\u4E24\u6B65\u6536\u8D27\xB7\u6536\u5230\u8D28\u68C0\u533A" },
      { id: "MV00002", type: "out", productId: "KP-C01", qty: 2, locationId: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", from: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", to: "\u4F9B\u5E94\u5546", opType: "\u4EA4\u8D27\u5355", ref: "BJ/OUT/00001", date: "2026-10-16", note: "\u8D28\u68C0\u4E0D\u5408\u683C\u9000\u4F9B\u5E94\u5546\uFF08\u4EA4\u8D27\u5355\u9000\u8D27\u7C7B\u578B\uFF09" },
      { id: "MV00003", type: "in", productId: "KP-C01", qty: 28, locationId: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-02", from: "BJ/\u6536\u8D27\u8D28\u68C0\u533A", to: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-02", opType: "\u4E0A\u67B6", ref: "BJ/STOR/00001", date: "2026-10-16", note: "\u4E0A\u67B6\u5230 A-02\uFF0818+10\uFF09" },
      { id: "MV00004", type: "out", productId: "KP-C01", qty: 20, locationId: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-01", from: "BJ/\u5E93\u5B58/A\u533A-\u5149\u5B66\u4EEA\u5668\u8D27\u67B6/A-01", to: "BJ/\u6253\u5305\u533A", opType: "\u62E3\u8D27", ref: "BJ/PICK/00001", date: "2026-10-20", note: "FIFO \u4ECE A-01 \u62E3\u8D27" },
      { id: "MV00005", type: "out", productId: "KP-C01", qty: 20, locationId: "BJ/\u6253\u5305\u533A", from: "BJ/\u6253\u5305\u533A", to: "BJ/\u51FA\u8D27\u533A", opType: "\u6253\u5305", ref: "BJ/PACK/00001", date: "2026-10-20", note: "\u88C5\u5165\u5305\u88F9 PACK0000002" },
      { id: "MV00006", type: "out", productId: "KP-C01", qty: 20, locationId: "BJ/\u51FA\u8D27\u533A", from: "BJ/\u51FA\u8D27\u533A", to: "\u5BA2\u6237", opType: "\u4EA4\u8D27\u5355", ref: "BJ/OUT/00002", date: "2026-10-20", note: "\u4EA4\u7ED9\u5BA2\u6237" }
    ],
    purchaseReturns: [
      { id: "BJ/OUT/00001", transferId: "BJ/IN/00001", productId: "KP-C01", qty: 2, price: 760, amount: 1520, date: "2026-10-16", reason: "\u8D28\u68C0\u4E0D\u5408\u683C\u9000\u4F9B\u5E94\u5546" }
    ],
    saleReturns: [],
    businessDate: BUSINESS_BASE_DATE,
    seq: {
      po: 21,
      so: 36,
      mv: 6,
      pr: 0,
      sr: 0,
      "BJ/IN": 1,
      "BJ/STOR": 1,
      "BJ/PICK": 1,
      "BJ/PACK": 1,
      "BJ/OUT": 2,
      "BJ/INT": 0,
      "BJ/RPL": 0,
      "SH/IN": 1,
      "SH/STOR": 0,
      "GZ/IN": 1,
      p: 7,
      s: 2,
      c: 3,
      w: 3,
      l: 20,
      r: 5
    },
    reservationMode: "confirm",
    // confirm 确认时 / manual 手动 / before 计划日期前
    starred: []
  };
}
function migrateLegacyReturnTypes(list) {
  for (const t of list || []) {
    if (t.opType === "\u91C7\u8D2D\u9000\u8D27\u5355" && t.to === "\u4F9B\u5E94\u5546") t.opType = "\u4EA4\u8D27\u5355";
  }
  return list;
}
function mergeDB(parsed) {
  const base = defaultDB();
  if (!parsed || typeof parsed !== "object") return base;
  return {
    ...base,
    ...parsed,
    stocks: Array.isArray(parsed.stocks) ? parsed.stocks : base.stocks,
    purchases: Array.isArray(parsed.purchases) ? parsed.purchases : base.purchases,
    sales: Array.isArray(parsed.sales) ? parsed.sales : base.sales,
    transfers: migrateLegacyReturnTypes(Array.isArray(parsed.transfers) ? parsed.transfers : base.transfers),
    moves: migrateLegacyReturnTypes(Array.isArray(parsed.moves) ? parsed.moves : base.moves),
    purchaseReturns: Array.isArray(parsed.purchaseReturns) ? parsed.purchaseReturns : base.purchaseReturns,
    saleReturns: Array.isArray(parsed.saleReturns) ? parsed.saleReturns : [],
    businessDate: parsed.businessDate || base.businessDate,
    starred: Array.isArray(parsed.starred) ? parsed.starred : [],
    seq: { ...base.seq, ...parsed.seq || {} }
  };
}
function normalizeConfig(snap) {
  const sc = Array.isArray(snap.storageCategories) && snap.storageCategories.length ? snap.storageCategories : deepClone(storageCategories);
  for (const s of storageCategories) {
    if (!sc.some((x) => x.id === s.id)) sc.push(deepClone(s));
  }
  snap.storageCategories = sc;
  const locs = Array.isArray(snap.locations) && snap.locations.length ? snap.locations : deepClone(locations);
  for (const l of locations) {
    const cur = locs.find((x) => x.id === l.id);
    if (cur && !cur.storageCategory && l.storageCategory) cur.storageCategory = l.storageCategory;
  }
  snap.locations = locs;
  const rules = Array.isArray(snap.putawayRules) && snap.putawayRules.length ? snap.putawayRules : deepClone(putawayRules);
  for (const rr of putawayRules) {
    const cur = rules.find((x) => x.id === rr.id);
    if (cur && !cur.storageCategory && rr.storageCategory) cur.storageCategory = rr.storageCategory;
  }
  snap.putawayRules = rules;
  return snap;
}
function loadSnapshot() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.db) return null;
    const arr = (key, seed) => Array.isArray(parsed[key]) && parsed[key].length ? parsed[key] : deepClone(seed);
    return normalizeConfig({
      app: parsed.app,
      version: parsed.version,
      products: arr("products", products),
      suppliers: arr("suppliers", suppliers),
      customers: arr("customers", customers),
      warehouses: arr("warehouses", warehouses),
      locations: arr("locations", locations),
      storageCategories: arr("storageCategories", storageCategories),
      putawayRules: arr("putawayRules", putawayRules),
      db: mergeDB(parsed.db)
    });
  } catch (e) {
    return null;
  }
}
function loadSessionAccount() {
  try {
    const u = localStorage.getItem(SESSION_KEY);
    return accounts.find((a) => a.username === u) || null;
  } catch (e) {
    return null;
  }
}
var useErpStore = defineStore("erp", {
  state: () => {
    const snap = loadSnapshot();
    const acc = loadSessionAccount();
    return {
      products: snap ? snap.products : deepClone(products),
      suppliers: snap ? snap.suppliers : deepClone(suppliers),
      customers: snap ? snap.customers : deepClone(customers),
      warehouses: snap ? snap.warehouses : deepClone(warehouses),
      locations: snap ? snap.locations : deepClone(locations),
      storageCategories: snap ? snap.storageCategories : deepClone(storageCategories),
      putawayRules: snap ? snap.putawayRules : deepClone(putawayRules),
      operationTypes: deepClone(operationTypes),
      removalStrategies: deepClone(removalStrategies),
      deliveryRoutes: deepClone(deliveryRoutes),
      roles,
      accounts,
      roleHome,
      currentUser: acc ? acc.username : null,
      currentRole: acc ? acc.role : "stock",
      db: snap ? snap.db : defaultDB(),
      logs: [],
      // 云端协同状态：local=仅本地演示；cloud=云端已同步；syncing=同步中；error=云端异常
      cloudSession: null,
      cloudRev: 0,
      syncStatus: "local",
      syncMessage: "",
      cloudSyncing: false
    };
  },
  getters: {
    productMap: (s) => Object.fromEntries(s.products.map((p) => [p.id, p])),
    supplierMap: (s) => Object.fromEntries(s.suppliers.map((p) => [p.id, p])),
    customerMap: (s) => Object.fromEntries(s.customers.map((p) => [p.id, p])),
    warehouseMap: (s) => Object.fromEntries(s.warehouses.map((p) => [p.code, p])),
    locationMap: (s) => Object.fromEntries(s.locations.map((p) => [p.id, p])),
    ruleMap: (s) => Object.fromEntries(s.putawayRules.map((p) => [p.id, p])),
    currentAccount() {
      return this.accounts.find((a) => a.username === this.currentUser) || null;
    },
    currentPerson() {
      return this.roles.find((r) => r.key === this.currentRole)?.person || "";
    },
    currentOperator() {
      return this.currentAccount?.name || this.currentPerson || this.currentRole || "\u7CFB\u7EDF";
    },
    // 客户退货单列表（按销售单行成交价红冲金额）
    saleReturnList() {
      return this.db.saleReturns.map((r) => ({
        ...r,
        productName: this.productMap[r.productId]?.name || r.productId,
        deliveryId: r.deliveryId,
        amount: Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0)
      }));
    },
    saleReturnStats() {
      const list = this.saleReturnList;
      return {
        count: list.length,
        qty: list.reduce((s, r) => s + Number(r.qty || 0), 0),
        amount: list.reduce((s, r) => s + r.amount, 0),
        byStatus: list.reduce((m, r) => {
          m[r.status || "\u5F85\u6536\u8D27"] = (m[r.status || "\u5F85\u6536\u8D27"] || 0) + 1;
          return m;
        }, {})
      };
    },
    // 内部库位：计入公司库存
    internalLocations() {
      return this.locations.filter((l) => ["\u5185\u90E8", "\u6536\u8D27\u8D28\u68C0", "\u6253\u5305", "\u51FA\u8D27"].includes(l.type));
    },
    internalLocationIds() {
      return this.internalLocations.map((l) => l.id);
    },
    // 可售库位：只有真正存货的货位（不含收货质检/打包/出货区）
    sellableLocations() {
      return this.locations.filter((l) => l.type === "\u5185\u90E8");
    },
    sellableLocationIds() {
      return this.sellableLocations.map((l) => l.id);
    },
    // 产品库存汇总（按仓库筛选时用 warehouseQty）
    stockSummary() {
      const incomingByProduct = {};
      for (const po of this.db.purchases.filter((x) => x.status !== "cancel")) {
        for (const l of po.lines || []) {
          incomingByProduct[l.productId] = (incomingByProduct[l.productId] || 0) + purchaseLineIncoming(l);
        }
      }
      return this.products.map((p) => {
        const rows = this.db.stocks.filter((s) => s.productId === p.id && this.internalLocationIds.includes(s.locationId));
        const sellableRows = rows.filter((s) => this.sellableLocationIds.includes(s.locationId));
        const qty = rows.reduce((sum, r) => sum + r.qty, 0);
        const reserved = rows.reduce((sum, r) => sum + (r.reserved || 0), 0);
        const available = Math.max(0, sellableRows.reduce((sum, r) => sum + r.qty, 0) - reserved);
        const inTransitPurchase = incomingByProduct[p.id] || 0;
        const suggestQty = Math.max(0, Number(p.safety || 0) - available - inTransitPurchase);
        const byWarehouse = {};
        for (const w of this.warehouses) {
          const wlocs = this.locations.filter((l) => l.warehouse === w.code).map((l) => l.id);
          byWarehouse[w.code] = rows.filter((r) => wlocs.includes(r.locationId)).reduce((s, r) => s + r.qty, 0);
        }
        return {
          ...p,
          qty,
          reserved,
          available,
          inTransitPurchase,
          suggestQty,
          byWarehouse,
          amount: qty * p.price,
          locations: rows.filter((r) => r.qty > 0).map((r) => ({
            locationId: r.locationId,
            locationName: this.locationMap[r.locationId]?.name || r.locationId,
            qty: r.qty,
            reserved: r.reserved || 0,
            batch: r.batch || "",
            sourceDoc: r.sourceDoc || ""
          })),
          warning: suggestQty > 0
        };
      });
    },
    // 库存预警 → 采购建议：建议采购量 = 安全库存 − 可用库存 − 在途采购
    purchaseSuggestions() {
      return this.stockSummary.filter((r) => r.suggestQty > 0).map((r) => ({ productId: r.id, name: r.name, unit: r.unit, safety: r.safety, available: r.available, inTransitPurchase: r.inTransitPurchase, suggestQty: r.suggestQty, price: r.price }));
    },
    // 采购订单台账（订单量 / 已收 / 已退 / 未清 / 毛额 / 退货额 / 净额）
    purchaseOrderLedger() {
      return this.db.purchases.map((p) => {
        const lines = (p.lines || []).map((l) => {
          const ordered = Number(l.orderedQty ?? l.qty);
          const received = Number(l.receivedQty ?? ordered);
          const returned = Number(l.returnedQty || 0);
          const closed = Number(l.closedQty || 0);
          return { ...l, orderedQty: ordered, receivedQty: received, returnedQty: returned, closedQty: closed, openQty: Math.max(0, ordered - received + returned - closed) };
        });
        const sum = (key) => lines.reduce((s, l) => s + l[key], 0);
        const grossAmount = lines.reduce((s, l) => s + l.receivedQty * purchaseLinePrice(l, this.productMap), 0);
        const returnAmount = lines.reduce((s, l) => s + l.returnedQty * purchaseLinePrice(l, this.productMap), 0);
        const openQty = sum("openQty");
        const receivedQty = sum("receivedQty");
        const expectedDate = p.expectedDate || p.date;
        const today = this.today();
        const overdueDays = openQty > 0 && expectedDate && expectedDate < today ? Math.round((Date.parse(today + "T00:00:00") - Date.parse(expectedDate + "T00:00:00")) / 864e5) : 0;
        const arrivalProgress = openQty <= 0 ? "\u5DF2\u5230\u9F50" : overdueDays > 0 ? "\u903E\u671F" : receivedQty > 0 ? "\u90E8\u5206\u5230\u8D27" : "\u672A\u5230\u8D27";
        return {
          ...p,
          lines,
          statusLabel: PURCHASE_STATUS[p.status] || p.status,
          expectedDate,
          overdueDays,
          arrivalProgress,
          followStatus: p.followStatus || "\u672A\u8DDF\u50AC",
          lastFollowDate: p.lastFollowDate || "",
          followLogs: p.followLogs || [],
          orderQty: sum("orderedQty"),
          receivedQty,
          returnedQty: sum("returnedQty"),
          openQty,
          grossAmount,
          returnAmount,
          netAmount: grossAmount - returnAmount
        };
      });
    },
    // 在途库存（仓库间中转）
    inTransit() {
      return this.db.stocks.filter((s) => s.locationId === "\u4ED3\u5E93\u95F4\u4E2D\u8F6C" && s.qty > 0).map((s) => ({ ...s, productName: this.productMap[s.productId]?.name || s.productId }));
    },
    totalSkuQty() {
      return this.stockSummary.reduce((s, r) => s + r.qty, 0);
    },
    totalStockAmount() {
      return this.stockSummary.reduce((s, r) => s + r.amount, 0);
    },
    totalReservedQty() {
      return this.stockSummary.reduce((s, r) => s + r.reserved, 0);
    },
    warningCount() {
      return this.stockSummary.filter((r) => r.warning).length;
    },
    pendingPurchase() {
      return this.db.purchases.filter((p) => !["done", "closed", "cancel"].includes(p.status));
    },
    pendingSale() {
      return this.db.sales.filter((s) => !["done", "delivered", "partial", "cancel"].includes(s.status));
    },
    // 按作业类型等待处理的调拨单（P3 概述看板；采购退货按界面文案单独显示）
    transferByOpType() {
      const map = {};
      for (const t of this.db.transfers) {
        if (t.status === "done" || t.status === "cancel") continue;
        const opType = this.opLabel(t);
        if (!map[opType]) map[opType] = { opType, total: 0, ready: 0, pending: 0, waiting: 0, starred: 0 };
        map[opType].total++;
        if (t.status === "ready") map[opType].ready++;
        if (t.status === "pending") map[opType].pending++;
        if (t.status === "waiting") map[opType].waiting++;
        if (this.db.starred.includes(t.id)) map[opType].starred++;
      }
      return Object.values(map);
    },
    pendingTransfers() {
      return this.db.transfers.filter((t) => !["done", "cancel"].includes(t.status));
    },
    transfersOf(idPrefix) {
      return this.db.transfers.filter((t) => t.id.startsWith(idPrefix));
    },
    // 业务关联：采购来源 / 销售去向 / 退货 / 调拨 / 当前库存
    linkage() {
      return this.products.map((p) => {
        const poList = this.db.purchases.filter((x) => x.status !== "cancel" && x.lines?.some((l) => l.productId === p.id && Number(l.receivedQty ?? l.qty) > 0));
        const soList = this.db.sales.filter((x) => x.lines?.some((l) => l.productId === p.id) && ["done", "delivered", "partial"].includes(x.status));
        const sumLines = (arr) => arr.reduce((s, x) => s + (x.lines || []).filter((l) => l.productId === p.id).reduce((a, l) => a + Number(l.receivedQty ?? l.qty), 0), 0);
        const prList = this.db.purchaseReturns.filter((x) => x.productId === p.id && x.businessSource !== "\u5BA2\u6237\u9000\u8D27");
        const srList = this.db.saleReturns.filter((x) => x.productId === p.id);
        const inQty = sumLines(poList);
        const outQty = sumLines(soList);
        const transferIn = this.db.transfers.filter((t) => t.status === "done" && this.internalLocationIds.includes(t.to)).reduce((s, t) => s + (t.lines || []).filter((l) => l.productId === p.id).reduce((a, l) => a + l.qty, 0), 0);
        const returnOut = prList.reduce((s, x) => s + x.qty, 0);
        const returnIn = srList.reduce((s, x) => s + x.qty, 0);
        return {
          id: p.id,
          name: p.name,
          image: p.image,
          purchaseCount: poList.length,
          saleCount: soList.length,
          inQty,
          outQty,
          transferIn,
          returnOut,
          returnIn,
          currentQty: this.qtyOf(p.id),
          purchaseIds: poList.map((x) => x.id),
          saleIds: soList.map((x) => x.id),
          returnIds: [...prList.map((x) => x.id), ...srList.map((x) => x.id)]
        };
      });
    },
    // 进销存汇总
    reportSummary() {
      const amtOfLines = (arr, key) => arr.reduce((s, x) => s + (x[key] || []).reduce((a, l) => a + Number(l.qty || 0) * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0), 0);
      const validPO = this.db.purchases.filter((p) => p.status !== "cancel");
      const donePO = validPO.filter((p) => ["done", "returned", "closed"].includes(p.status));
      const doneSO = this.db.sales.filter((s) => ["done", "delivered", "partial", "returned", "partial_return"].includes(s.status));
      const validSO = this.db.sales.filter((s) => !["cancel", "draft"].includes(s.status));
      const doneT = this.db.transfers.filter((t) => t.status === "done");
      const purchaseQty = validPO.reduce((s, p) => s + (p.lines || []).reduce((a, l) => a + Number(l.receivedQty ?? l.qty), 0), 0);
      const purchaseAmount = validPO.reduce((s, p) => s + (p.lines || []).reduce((a, l) => a + Number(l.receivedQty ?? l.qty) * purchaseLinePrice(l, this.productMap), 0), 0);
      const validPurchaseReturns = this.db.purchaseReturns.filter((x) => x.businessSource !== "\u5BA2\u6237\u9000\u8D27");
      const purchaseReturnAmount = validPurchaseReturns.reduce((s, x) => s + Number(x.amount ?? x.qty * (this.productMap[x.productId]?.price ?? 0)), 0);
      const saleAmount = doneSO.reduce((sum, s) => sum + (this.saleOrderStats(s.id)?.deliveredAmount || 0), 0);
      const saleQty = doneSO.reduce((sum, s) => sum + (this.saleOrderStats(s.id)?.deliveredQty || 0), 0);
      return {
        purchaseCount: validPO.filter((p) => (p.lines || []).some((l) => Number(l.receivedQty ?? l.qty) > 0)).length,
        purchaseQty,
        purchaseAmount,
        purchaseReturnAmount,
        purchaseNetAmount: purchaseAmount - purchaseReturnAmount,
        saleCount: doneSO.length,
        saleQty,
        saleAmount,
        transferCount: doneT.length,
        returnOutQty: validPurchaseReturns.reduce((s, x) => s + x.qty, 0),
        returnInQty: this.db.saleReturns.reduce((s, x) => s + x.qty, 0),
        saleReturnAmount: this.saleReturnStats.amount,
        saleNetAmount: saleAmount - this.saleReturnStats.amount,
        stockQty: this.totalSkuQty,
        stockAmount: this.totalStockAmount,
        reservedQty: this.totalReservedQty,
        inTransitQty: this.inTransit.reduce((s, x) => s + x.qty, 0),
        warningCount: this.warningCount,
        overdueCount: this.db.sales.filter((s) => !["done", "delivered", "cancel"].includes(s.status) && (s.promiseDate || s.date) < this.today()).length,
        purchaseDoneRate: this.db.purchases.length ? Math.round(donePO.length / this.db.purchases.length * 100) : 0,
        saleDoneRate: validSO.length ? Math.round(doneSO.length / validSO.length * 100) : 0,
        saleReturnRate: saleAmount ? Math.round(this.saleReturnStats.amount / saleAmount * 1e3) / 10 : 0
      };
    },
    // 销售分析：默认全量；按日期范围与订单状态筛选的方法在 actions 中
    salesAnalysis() {
      return this.salesAnalysisFiltered({});
    },
    // 出入库趋势：按已完成单据的业务日期 + 来源方向聚合
    // 采购入库 = 仅「供应商 → 收货」；客户退货收货 = 仅「客户 → 收货」单独成柱；不含仓库间中转
    // 客户交货 = 交货单 → 客户；采购退货 = 交货单 → 供应商
    trendData() {
      const map = {};
      for (const t of this.db.transfers.filter((x) => x.status === "done")) {
        const d = t.date || "\u672A\u6807\u6CE8";
        if (!map[d]) map[d] = { date: d, in: 0, customerReturn: 0, delivery: 0, purchaseReturn: 0 };
        const qty = (t.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0);
        if (t.opType === "\u6536\u8D27" && t.from === "\u4F9B\u5E94\u5546") map[d].in += qty;
        else if (t.opType === "\u6536\u8D27" && t.from === "\u5BA2\u6237") map[d].customerReturn += qty;
        else if (t.opType === "\u4EA4\u8D27\u5355" && t.to === "\u5BA2\u6237") map[d].delivery += qty;
        else if ((t.opType === "\u4EA4\u8D27\u5355" || t.opType === "\u91C7\u8D2D\u9000\u8D27\u5355") && t.to === "\u4F9B\u5E94\u5546" && t.businessSource !== "\u5BA2\u6237\u9000\u8D27") map[d].purchaseReturn += qty;
      }
      return Object.values(map).sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
    },
    // 库存资金按类别构成
    categoryAmount() {
      const map = {};
      for (const r of this.stockSummary) map[r.category] = (map[r.category] || 0) + r.amount;
      return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    },
    // 库存资金按仓库构成
    warehouseAmount() {
      return this.warehouses.map((w) => ({
        name: w.name,
        value: this.stockSummary.reduce((s, r) => s + (r.byWarehouse[w.code] || 0) * r.price, 0)
      }));
    },
    // 移动分析（按业务方向拆行：收货 → 采购收货 / 客户退货收货；交货单 → 客户交货 / 采购退货）
    moveAnalysis() {
      const map = {};
      for (const t of this.db.transfers.filter((t2) => t2.status === "done")) {
        let opType;
        if (t.opType === "\u6536\u8D27") {
          if (t.from === "\u5BA2\u6237") opType = "\u5BA2\u6237\u9000\u8D27\u6536\u8D27";
          else if (t.from === "\u4ED3\u5E93\u95F4\u4E2D\u8F6C") opType = "\u4E2D\u8F6C\u6536\u8D27";
          else opType = "\u91C7\u8D2D\u6536\u8D27";
        } else if (t.opType === "\u4EA4\u8D27\u5355") {
          opType = t.to === "\u4F9B\u5E94\u5546" ? t.businessSource === "\u5BA2\u6237\u9000\u8D27" ? "\u5BA2\u6237\u9000\u8D27\u8F6C\u9000\u4F9B\u5E94\u5546" : "\u91C7\u8D2D\u9000\u8D27" : "\u5BA2\u6237\u4EA4\u8D27";
        } else {
          opType = t.opType === "\u91C7\u8D2D\u9000\u8D27\u5355" ? "\u91C7\u8D2D\u9000\u8D27" : t.opType;
        }
        if (!map[opType]) map[opType] = { opType, qty: 0, count: 0 };
        map[opType].qty += (t.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0);
        map[opType].count++;
      }
      return Object.values(map).sort((a, b) => b.qty - a.qty);
    }
  },
  actions: {
    // 销售分析：默认全量；支持日期范围与订单状态筛选（ReportView）
    salesAnalysis() {
      return this.salesAnalysisFiltered({});
    },
    salesAnalysisFiltered({ from = "", to = "", status = "" } = {}) {
      const allSO = this.db.sales.filter((s) => !["cancel", "draft"].includes(s.status));
      const inRange = (s) => (!from || (s.date || "") >= from) && (!to || (s.date || "") <= to);
      const matchStatus = (s) => !status || this.saleStatus(s.id) === status;
      const validSO = allSO.filter((s) => inRange(s) && matchStatus(s));
      const doneSO = validSO.filter((s) => ["done", "delivered", "partial", "returned", "partial_return"].includes(s.status));
      const linePrice = (l, p) => Number(l.price ?? this.productMap[p]?.price ?? 0);
      const month = this.today().slice(0, 7);
      const byCustomer = {}, byProduct = {}, byWarehouse = {};
      const statsMap = {};
      for (const s of validSO) {
        const st = this.saleOrderStats(s.id) || { delivered: {}, deliveredQty: 0, deliveredAmount: 0, returned: {}, returnedQty: 0, returnedAmount: 0 };
        statsMap[s.id] = st;
        const c = byCustomer[s.customerId] || (byCustomer[s.customerId] = { customerId: s.customerId, name: this.customerMap[s.customerId]?.name || s.customerId, orderCount: 0, qty: 0, amount: 0, returnedQty: 0, returnedAmount: 0 });
        c.orderCount++;
        for (const [pid, qty] of Object.entries(st.delivered)) {
          const amt = qty * linePrice({ price: s.lines?.find((l) => l.productId === pid)?.price }, pid);
          c.qty += qty;
          c.amount += amt;
          const p = byProduct[pid] || (byProduct[pid] = { productId: pid, name: this.productMap[pid]?.name || pid, qty: 0, amount: 0, returnedQty: 0 });
          p.qty += qty;
          p.amount += amt;
        }
        const w = byWarehouse[s.warehouse] || (byWarehouse[s.warehouse] = { warehouse: s.warehouse, name: this.warehouseMap[s.warehouse]?.name || s.warehouse, orderCount: 0, qty: 0, amount: 0 });
        w.orderCount++;
        w.qty += st.deliveredQty;
        w.amount += st.deliveredAmount;
      }
      const activeReturns = this.db.saleReturns.filter((r) => validSO.some((s) => s.id === r.saleId) && this.db.transfers.find((t) => t.id === r.id)?.status !== "cancel");
      for (const r of activeReturns) {
        const amt = Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0);
        const c = byCustomer[allSO.find((s) => s.id === r.saleId)?.customerId];
        if (c) {
          c.returnedQty += Number(r.qty || 0);
          c.returnedAmount += amt;
          c.netAmount = c.amount - c.returnedAmount;
        }
        const p = byProduct[r.productId];
        if (p) p.returnedQty += Number(r.qty || 0);
      }
      for (const c of Object.values(byCustomer)) if (c.netAmount === void 0) c.netAmount = c.amount;
      const custList = Object.values(byCustomer).map((c) => ({ ...c, returnRate: c.amount ? Math.round(c.returnedAmount / c.amount * 1e3) / 10 : 0 }));
      const prodList = Object.values(byProduct);
      const overdueOrders = validSO.filter((s) => !["done", "delivered", "returned", "partial_return"].includes(s.status) && (s.promiseDate || s.date) < this.today());
      const delivAmount = doneSO.reduce((a, s) => a + (statsMap[s.id]?.deliveredAmount || 0), 0);
      const returnAmount = activeReturns.reduce((a, r) => a + Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0), 0);
      const trendMap = {};
      for (const s of validSO) {
        const m = (s.date || "").slice(0, 7);
        if (!m) continue;
        const st = statsMap[s.id] || this.saleOrderStats(s.id);
        if (!trendMap[m]) trendMap[m] = { month: m, amount: 0, returnAmount: 0, qty: 0 };
        trendMap[m].amount += st?.deliveredAmount || 0;
        trendMap[m].qty += st?.deliveredQty || 0;
      }
      for (const r of activeReturns) {
        const m = (r.date || "").slice(0, 7);
        if (!trendMap[m]) trendMap[m] = { month: m, amount: 0, returnAmount: 0, qty: 0 };
        trendMap[m].returnAmount += Number(r.qty || 0) * Number(r.price ?? this.productMap[r.productId]?.price ?? 0);
      }
      return {
        byCustomer: custList,
        byProduct: prodList,
        byWarehouse: Object.values(byWarehouse),
        topCustomers: [...custList].sort((a, b) => b.amount - a.amount).slice(0, 5),
        topProducts: [...prodList].sort((a, b) => b.amount - a.amount).slice(0, 5),
        monthlyTrend: Object.values(trendMap).sort((a, b) => a.month.localeCompare(b.month)).slice(-8),
        overdueOrders,
        completionRate: validSO.length ? Math.round(doneSO.length / validSO.length * 100) : 0,
        returnRate: delivAmount ? Math.round(returnAmount / delivAmount * 1e3) / 10 : 0,
        monthlySales: doneSO.filter((s) => s.date?.startsWith(month)).reduce((a, s) => a + (statsMap[s.id]?.deliveredAmount || 0), 0),
        monthlyReturnQty: activeReturns.filter((r) => r.date?.startsWith(month)).reduce((a, r) => a + Number(r.qty || 0), 0)
      };
    },
    // 带参数的库存查询（Pinia 中带参方法放 actions，getter 无法接收外部参数）
    qtyOf(productId) {
      const ids = this.internalLocationIds;
      return this.db.stocks.filter((s) => s.productId === productId && ids.includes(s.locationId)).reduce((sum, r) => sum + r.qty, 0);
    },
    qtyAt(productId, locationId) {
      const row = this.db.stocks.find((s) => s.productId === productId && s.locationId === locationId);
      return row ? row.qty : 0;
    },
    reservedOf(productId, warehouse) {
      return this.db.stocks.filter((s) => s.productId === productId && s.locationId !== "\u4F9B\u5E94\u5546" && s.locationId !== "\u5BA2\u6237" && (!warehouse || this.locationMap[s.locationId]?.warehouse === warehouse)).reduce((sum, r) => sum + (r.reserved || 0), 0);
    },
    availableOf(productId, warehouse) {
      const ids = this.sellableLocationIds.filter((id) => !warehouse || this.locationMap[id]?.warehouse === warehouse);
      const sellable = this.db.stocks.filter((s) => s.productId === productId && ids.includes(s.locationId)).reduce((sum, r) => sum + r.qty, 0);
      return Math.max(0, sellable - this.reservedOf(productId, warehouse));
    },
    // 按位置统计库存（P3 报表 9.3）
    stockByLocation(warehouseFilter) {
      const rows = this.db.stocks.filter((s) => s.qty > 0 && this.internalLocationIds.includes(s.locationId));
      return rows.filter((r) => !warehouseFilter || this.locationMap[r.locationId]?.warehouse === warehouseFilter).map((r) => ({
        ...r,
        locationName: this.locationMap[r.locationId]?.name || r.locationId,
        type: this.locationMap[r.locationId]?.type || "",
        productName: this.productMap[r.productId]?.name || r.productId,
        amount: r.qty * (this.productMap[r.productId]?.price || 0)
      })).sort((a, b) => a.locationId.localeCompare(b.locationId));
    },
    snapshotPayload() {
      return {
        app: APP_NAME,
        version: 3,
        products: this.products,
        suppliers: this.suppliers,
        customers: this.customers,
        warehouses: this.warehouses,
        locations: this.locations,
        storageCategories: this.storageCategories,
        putawayRules: this.putawayRules,
        db: this.db
      };
    },
    applySnapshot(snap) {
      if (!snap || !snap.db) return;
      const cfg = normalizeConfig({
        products: deepClone(snap.products),
        suppliers: deepClone(snap.suppliers),
        customers: deepClone(snap.customers),
        warehouses: deepClone(snap.warehouses),
        locations: deepClone(snap.locations),
        storageCategories: deepClone(snap.storageCategories),
        putawayRules: deepClone(snap.putawayRules)
      });
      const arr = (key, seed) => Array.isArray(cfg[key]) && cfg[key].length ? cfg[key] : deepClone(seed);
      this.products = arr("products", products);
      this.suppliers = arr("suppliers", suppliers);
      this.customers = arr("customers", customers);
      this.warehouses = arr("warehouses", warehouses);
      this.locations = arr("locations", locations);
      this.storageCategories = arr("storageCategories", storageCategories);
      this.putawayRules = arr("putawayRules", putawayRules);
      this.db = mergeDB(snap.db);
    },
    persist() {
      const payload = this.snapshotPayload();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      this.queueCloudPush();
    },
    // ===== 云端多人同步（WorkBuddy 账号登录后自动启用）=====
    queueCloudPush() {
      if (typeof window === "undefined" || !this.cloudSession) return;
      if (cloudPushTimer) clearTimeout(cloudPushTimer);
      cloudPushTimer = setTimeout(() => {
        cloudPushTimer = null;
        this.pushToCloud();
      }, 350);
    },
    async pushToCloud() {
      if (!this.cloudSession || this.cloudSyncing) return;
      this.cloudSyncing = true;
      this.syncStatus = "syncing";
      try {
        const api = await Promise.resolve().then(() => (init_cloudSync(), cloudSync_exports));
        const row = await api.writeCloudState({
          snapshot: this.snapshotPayload(),
          rev: this.cloudRev,
          updatedBy: this.currentOperator
        });
        if (!row) {
          this.cloudSyncing = false;
          await this.pullFromCloud(true);
          this.syncStatus = "error";
          this.syncMessage = "\u5176\u4ED6\u6210\u5458\u521A\u66F4\u65B0\u4E86\u4E91\u7AEF\u6570\u636E\uFF0C\u5DF2\u81EA\u52A8\u62C9\u53D6\u6700\u65B0\u7248\u672C\uFF0C\u8BF7\u91CD\u65B0\u6267\u884C\u672C\u6B21\u64CD\u4F5C";
          if (typeof window !== "undefined") ElMessage.warning(this.syncMessage);
          return;
        }
        this.cloudRev = Number(row.rev || 0);
        this.syncStatus = "cloud";
        this.syncMessage = "";
        lastCloudError = "";
      } catch (e) {
        this.syncStatus = "error";
        this.syncMessage = `\u4E91\u7AEF\u540C\u6B65\u5931\u8D25\uFF1A${e?.message || "\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u70B9\u51FB\u91CD\u8BD5"}`;
        if (this.syncMessage !== lastCloudError && typeof window !== "undefined") {
          lastCloudError = this.syncMessage;
          ElMessage.error(this.syncMessage);
        }
      } finally {
        this.cloudSyncing = false;
      }
    },
    async pullFromCloud(silent = false) {
      if (!this.cloudSession || this.cloudSyncing) return;
      try {
        const api = await Promise.resolve().then(() => (init_cloudSync(), cloudSync_exports));
        const row = await api.readCloudState();
        if (!row) {
          await this.pushToCloud();
          return;
        }
        const remoteRev = Number(row.rev || 0);
        if (remoteRev > this.cloudRev) {
          this.applySnapshot(row.snapshot);
          this.cloudRev = remoteRev;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshotPayload()));
          this.syncStatus = "cloud";
          this.syncMessage = "";
          lastCloudError = "";
          this.addLog("info", `\u5DF2\u540C\u6B65\u4E91\u7AEF\u6700\u65B0\u6570\u636E\uFF08\u7248\u672C ${remoteRev}\uFF09`);
          if (!silent && typeof window !== "undefined") ElMessage.info("\u5DF2\u540C\u6B65\u5176\u4ED6\u6210\u5458\u7684\u6700\u65B0\u6570\u636E");
        } else {
          this.syncStatus = "cloud";
          this.syncMessage = "";
          lastCloudError = "";
        }
      } catch (e) {
        this.syncStatus = "error";
        this.syncMessage = `\u4E91\u7AEF\u8FDE\u63A5\u5931\u8D25\uFF1A${e?.message || "\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u70B9\u51FB\u91CD\u8BD5"}`;
        if (this.syncMessage !== lastCloudError && typeof window !== "undefined") {
          lastCloudError = this.syncMessage;
          ElMessage.error(this.syncMessage);
        }
      }
    },
    async initCloudSync() {
      if (typeof window === "undefined") return;
      try {
        const api = await Promise.resolve().then(() => (init_cloudSync(), cloudSync_exports));
        const session = await api.getCloudSession();
        this.cloudSession = session;
        if (!session) {
          this.syncStatus = "local";
          return;
        }
        await this.pullFromCloud(true);
        if (cloudPullTimer) clearInterval(cloudPullTimer);
        cloudPullTimer = setInterval(() => this.pullFromCloud(false), CLOUD_PULL_INTERVAL);
        window.addEventListener("focus", () => this.pullFromCloud(false));
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") this.pullFromCloud(false);
        });
      } catch (e) {
        this.syncStatus = "error";
        this.syncMessage = `\u4E91\u7AEF\u521D\u59CB\u5316\u5931\u8D25\uFF1A${e?.message || ""}`;
      }
    },
    async cloudSignIn() {
      const api = await Promise.resolve().then(() => (init_cloudSync(), cloudSync_exports));
      await api.signInWithWorkBuddy();
    },
    async cloudSignOut() {
      if (cloudPullTimer) {
        clearInterval(cloudPullTimer);
        cloudPullTimer = null;
      }
      if (cloudPushTimer) {
        clearTimeout(cloudPushTimer);
        cloudPushTimer = null;
      }
      if (this.cloudSession) {
        const api = await Promise.resolve().then(() => (init_cloudSync(), cloudSync_exports));
        await api.signOutCloud();
      }
      this.cloudSession = null;
      this.cloudRev = 0;
      this.syncStatus = "local";
      this.syncMessage = "";
    },
    async manualSync() {
      if (!this.cloudSession) return;
      await this.pullFromCloud(true);
      if (this.syncStatus === "cloud") await this.pushToCloud();
    },
    addLog(level, text) {
      const now = /* @__PURE__ */ new Date();
      this.logs.unshift({
        time: now.toLocaleTimeString("zh-CN", { hour12: false }),
        date: now.toISOString().slice(0, 10),
        level,
        text,
        by: this.currentOperator
      });
      if (this.logs.length > 100) this.logs.length = 100;
    },
    // 销售订单时间线（持久化在 db.sales[].timeline）
    addTimeline(saleId, action, detail) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return;
      if (!Array.isArray(so.timeline)) so.timeline = [];
      so.timeline.push({ at: (/* @__PURE__ */ new Date()).toISOString(), by: this.currentOperator, action, detail: detail || "" });
    },
    // 某交货单各产品的已交付 / 已退 / 剩余可退
    returnableOf(deliveryId) {
      const d = this.db.transfers.find((x) => x.id === deliveryId);
      if (!d || d.opType !== "\u4EA4\u8D27\u5355" || d.status !== "done") return [];
      const returned = {};
      for (const r of this.db.saleReturns.filter((x) => x.deliveryId === deliveryId)) {
        const doc = this.db.transfers.find((t) => t.id === r.id);
        if (doc?.status === "cancel") continue;
        returned[r.productId] = (returned[r.productId] || 0) + Number(r.qty || 0);
      }
      return (d.lines || []).map((l) => ({
        productId: l.productId,
        delivered: Number(l.qty || 0),
        returned: returned[l.productId] || 0,
        remaining: Math.max(0, Number(l.qty || 0) - (returned[l.productId] || 0))
      }));
    },
    setRole(key) {
      this.currentRole = key;
      const r = this.roles.find((x) => x.key === key);
      this.addLog("info", `\u5207\u6362\u89D2\u8272\uFF1A${r ? r.name : key}`);
    },
    login(username, password) {
      const acc = this.accounts.find((a) => a.username === username && a.password === password);
      if (!acc) return { ok: false, msg: "\u8D26\u53F7\u6216\u5BC6\u7801\u9519\u8BEF\uFF0C\u8BF7\u4F7F\u7528\u4E0B\u65B9\u6F14\u793A\u8D26\u53F7" };
      this.currentUser = acc.username;
      this.currentRole = acc.role;
      localStorage.setItem(SESSION_KEY, acc.username);
      this.addLog("success", `\u8D26\u53F7 ${acc.username} \u767B\u5F55\u6210\u529F`);
      return { ok: true, msg: `\u6B22\u8FCE\uFF0C\u8D26\u53F7 ${acc.username}`, home: this.roleHome[acc.role] };
    },
    logout() {
      const name = this.currentAccount?.name;
      this.currentUser = null;
      localStorage.removeItem(SESSION_KEY);
      this.addLog("info", `${name || "\u7528\u6237"} \u9000\u51FA\u767B\u5F55`);
    },
    switchAccount(roleKey) {
      const acc = this.accounts.find((a) => a.role === roleKey);
      if (!acc) return { ok: false, msg: "\u672A\u627E\u5230\u5BF9\u5E94\u6F14\u793A\u8D26\u53F7" };
      this.currentUser = acc.username;
      this.currentRole = acc.role;
      localStorage.setItem(SESSION_KEY, acc.username);
      this.addLog("info", `\u5207\u6362\u6F14\u793A\u8D26\u53F7\uFF1A${acc.name}`);
      return { ok: true, home: this.roleHome[roleKey] };
    },
    nextId(prefix) {
      this.db.seq[prefix] = (this.db.seq[prefix] || 0) + 1;
      return `${prefix.toUpperCase()}${String(this.db.seq[prefix]).padStart(5, "0")}`;
    },
    nextDoc(warehouse, prefix) {
      const key = `${warehouse}/${prefix}`;
      this.db.seq[key] = (this.db.seq[key] || 0) + 1;
      return `${key}/${String(this.db.seq[key]).padStart(5, "0")}`;
    },
    nextMasterId(prefix, width = 5) {
      this.db.seq[prefix] = (this.db.seq[prefix] || 0) + 1;
      return `${prefix.toUpperCase()}${String(this.db.seq[prefix]).padStart(width, "0")}`;
    },
    // 业务日期：固定基准日，新建单据不再自动顺延；仅在手动推进时 +1 天
    today() {
      return this.db?.businessDate || BUSINESS_BASE_DATE;
    },
    // 界面作业文案：底层保持 P3 手册的「交货单」类型，靠 to==='供应商' 区分采购退货
    opLabel(t) {
      if (!t) return "";
      if (t.to === "\u4F9B\u5E94\u5546" && (t.opType === "\u4EA4\u8D27\u5355" || t.opType === "\u91C7\u8D2D\u9000\u8D27\u5355")) {
        return t.businessSource === "\u5BA2\u6237\u9000\u8D27" ? "\u9000\u4F9B\u5E94\u5546" : "\u91C7\u8D2D\u9000\u8D27";
      }
      return t.opType;
    },
    advanceBusinessDate() {
      const cur = this.today();
      const d = /* @__PURE__ */ new Date(`${cur}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      this.db.businessDate = d.toISOString().slice(0, 10);
      return this.db.businessDate;
    },
    // ===== 库存原语 =====
    // sourceDoc 用于按来源收货单/质量异常单追踪质检区批次，防止退错同物料其他来源的货
    increase(productId, locationId, qty, batch, sourceDoc) {
      let row = this.db.stocks.find((s) => s.productId === productId && s.locationId === locationId && (s.batch || "") === (batch || "") && (s.sourceDoc || "") === (sourceDoc || ""));
      if (!row) {
        row = { productId, locationId, qty: 0, reserved: 0, batch: batch || "", sourceDoc: sourceDoc || "" };
        this.db.stocks.push(row);
      }
      row.qty += Number(qty);
    },
    // 按策略从库位扣减（fifo/lifo/location），返回明细
    deduct(productId, qty, { locations: locations2, warehouse, strategy = "fifo", useReserved = false } = {}) {
      let remain = Number(qty);
      const ids = locations2 || this.sellableLocationIds.filter((id) => !warehouse || this.locationMap[id]?.warehouse === warehouse);
      let rows = this.db.stocks.filter((s) => s.productId === productId && ids.includes(s.locationId) && s.qty > 0);
      if (strategy === "fifo") rows.sort((a, b) => (a.batch || "").localeCompare(b.batch || "") || a.locationId.localeCompare(b.locationId));
      else if (strategy === "lifo") rows.sort((a, b) => (b.batch || "").localeCompare(a.batch || "") || a.locationId.localeCompare(b.locationId));
      else rows.sort((a, b) => a.locationId.localeCompare(b.locationId));
      const detail = [];
      for (const row of rows) {
        if (remain <= 0) break;
        const usable = useReserved ? row.qty : Math.max(0, row.qty - (row.reserved || 0));
        const use = Math.min(usable, remain);
        if (use <= 0) continue;
        row.qty -= use;
        if (useReserved && row.reserved) row.reserved = Math.max(0, row.reserved - use);
        remain -= use;
        detail.push({ locationId: row.locationId, qty: use, batch: row.batch || "" });
      }
      return { ok: remain === 0, detail, remaining: remain };
    },
    reserve(productId, qty, warehouse) {
      let remain = Number(qty);
      const ids = this.sellableLocationIds.filter((id) => !warehouse || this.locationMap[id]?.warehouse === warehouse);
      const rows = this.db.stocks.filter((s) => s.productId === productId && ids.includes(s.locationId) && s.qty > (s.reserved || 0)).sort((a, b) => (a.batch || "").localeCompare(b.batch || ""));
      for (const row of rows) {
        if (remain <= 0) break;
        const free = row.qty - (row.reserved || 0);
        const use = Math.min(free, remain);
        row.reserved = (row.reserved || 0) + use;
        remain -= use;
      }
      return remain === 0;
    },
    unreserve(productId, qty, warehouse) {
      let remain = Number(qty);
      const rows = this.db.stocks.filter((s) => s.productId === productId && (s.reserved || 0) > 0 && (!warehouse || this.locationMap[s.locationId]?.warehouse === warehouse)).sort((a, b) => (b.reserved || 0) - (a.reserved || 0));
      for (const row of rows) {
        if (remain <= 0) break;
        const use = Math.min(row.reserved, remain);
        row.reserved -= use;
        remain -= use;
      }
    },
    addMove(type, productId, qty, from, to, opType, ref, date, note) {
      this.db.moves.unshift({
        id: this.nextId("mv"),
        type,
        productId,
        qty: Number(qty),
        locationId: to && this.internalLocationIds.includes(to) ? to : from,
        from,
        to,
        opType,
        ref,
        date: date || this.today(),
        note
      });
    },
    // ===== 上架规则：计算建议货位（P3 第 11 章）=====
    suggestPutaway(productId, qty) {
      const p = this.productMap[productId];
      if (!p) return { locationId: "BJ/\u5E93\u5B58", reason: "\u4EA7\u54C1\u4E0D\u5B58\u5728\uFF0C\u56DE\u843D\u5230 BJ/\u5E93\u5B58" };
      const rule = this.putawayRules.find((r) => r.category === p.category);
      if (!rule) return { locationId: "BJ/\u5E93\u5B58", reason: "\u672A\u5339\u914D\u4E0A\u67B6\u89C4\u5219\uFF0C\u56DE\u843D\u5230 BJ/\u5E93\u5B58" };
      if (rule.subLocation === "\u5426") {
        return { locationId: rule.storageTo, reason: `\u89C4\u5219 ${rule.id}\uFF1A${p.category} \u2192 ${rule.storageTo}` };
      }
      const children = this.locations.filter((l) => l.parent === rule.storageTo && l.storageCategory === rule.storageCategory);
      const sc = this.storageCategories.find((s) => s.name === rule.storageCategory);
      let best = null;
      for (const loc of children) {
        const rows = this.db.stocks.filter((s) => s.locationId === loc.id && s.qty > 0);
        const same = rows.filter((s) => s.productId === productId);
        const other = rows.filter((s) => s.productId !== productId);
        if (sc?.allowNew === "\u4F4D\u7F6E\u5185\u4EA7\u54C1\u76F8\u540C\u65F6" && other.length) continue;
        if (sc?.allowNew === "\u4F4D\u7F6E\u4E3A\u7A7A\u65F6" && rows.length) continue;
        const cap = sc?.capacity?.[productId];
        if (cap && same.reduce((s, r) => s + r.qty, 0) + qty > cap) continue;
        if (sc?.maxWeight) {
          const w = rows.reduce((s, r) => s + r.qty * (this.productMap[r.productId]?.weight || 0), 0) + qty * (p.weight || 0);
          if (w > sc.maxWeight) continue;
        }
        if (!best || same.length > 0) best = loc;
        if (same.length > 0) break;
      }
      if (!best) {
        return { locationId: rule.storageTo, reason: `\u5404\u8D27\u4F4D\u653E\u4E0D\u4E0B\u6574\u884C ${qty}\uFF0C\u56DE\u843D\u5230 ${rule.storageTo}\uFF08\u7CFB\u7EDF\u4E0D\u81EA\u52A8\u62C6\u884C\uFF09` };
      }
      return { locationId: best.id, reason: `\u89C4\u5219 ${rule.id}\uFF1A${p.category} \u2192 ${best.name}\uFF08${rule.storageCategory}\uFF09` };
    },
    // ===== 采购：确认生成收货单（两步收货第 1 步）=====
    createPurchase({ supplierId, warehouse, lines, date, expectedDate, note, supplierDoc }) {
      if (!lines?.length) return { ok: false, msg: "\u8BF7\u81F3\u5C11\u6DFB\u52A0\u4E00\u884C\u91C7\u8D2D\u660E\u7EC6" };
      if (lines.some((l) => !l.productId || l.qty <= 0)) return { ok: false, msg: "\u91C7\u8D2D\u660E\u7EC6\u7684\u4EA7\u54C1\u6216\u6570\u91CF\u65E0\u6548" };
      if (lines.some((l) => l.price !== void 0 && Number(l.price) < 0)) return { ok: false, msg: "\u91C7\u8D2D\u5355\u4EF7\u4E0D\u80FD\u4E3A\u8D1F\u6570" };
      const wh = warehouse || "BJ";
      const d = date || this.today();
      const id = this.nextId("po");
      this.db.purchases.unshift({
        id,
        supplierId,
        warehouse: wh,
        date: d,
        expectedDate: expectedDate || d,
        supplierDoc,
        status: "confirm",
        note,
        followStatus: "\u672A\u8DDF\u50AC",
        lastFollowDate: "",
        followLogs: [],
        createdBy: this.currentOperator,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        lines: lines.map((l) => ({
          ...l,
          qty: Number(l.qty),
          orderedQty: Number(l.qty),
          receivedQty: 0,
          returnedQty: 0,
          closedQty: 0,
          price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0)
        }))
      });
      const rcLoc = `${wh}/\u6536\u8D27\u8D28\u68C0\u533A`;
      const receiptId = this.nextDoc(wh, "IN");
      this.db.transfers.unshift({
        id: receiptId,
        opType: "\u6536\u8D27",
        warehouse: wh,
        from: "\u4F9B\u5E94\u5546",
        to: rcLoc,
        sourceDoc: id,
        status: "ready",
        date: d,
        lines: lines.map((l, idx) => ({ productId: l.productId, orderedQty: Number(l.qty), receivedQty: Number(l.qty), qty: Number(l.qty), price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0), poLineIndex: idx }))
      });
      this.persist();
      this.addLog("success", `\u91C7\u8D2D\u5355 ${id} \u5DF2\u786E\u8BA4\uFF0C\u751F\u6210\u6536\u8D27\u5355 ${receiptId}\uFF08\u2192 ${rcLoc}\uFF09`);
      return { ok: true, id, receiptId, msg: `\u91C7\u8D2D\u5355 ${id} \u5DF2\u786E\u8BA4\uFF0C\u751F\u6210\u6536\u8D27\u5355 ${receiptId}` };
    },
    // 修改预计到货日：只改预计日，保留下单日期，并记入跟催日志
    updatePurchaseExpectedDate(poId, expectedDate, note = "") {
      const po = this.db.purchases.find((p) => p.id === poId);
      if (!po) return { ok: false, msg: "\u91C7\u8D2D\u5355\u4E0D\u5B58\u5728" };
      if (!expectedDate) return { ok: false, msg: "\u8BF7\u9009\u62E9\u9884\u8BA1\u5230\u8D27\u65E5" };
      const before = po.expectedDate || po.date;
      po.expectedDate = expectedDate;
      po.followStatus = "\u5DF2\u786E\u8BA4\u5EF6\u671F";
      po.lastFollowDate = this.today();
      po.followLogs = [...po.followLogs || [], {
        date: this.today(),
        status: "\u5DF2\u786E\u8BA4\u5EF6\u671F",
        note: note || `\u9884\u8BA1\u5230\u8D27\u65E5 ${before} \u2192 ${expectedDate}`,
        operator: this.currentOperator
      }];
      this.persist();
      this.addLog("info", `\u91C7\u8D2D\u5355 ${poId} \u9884\u8BA1\u5230\u8D27\u65E5 ${before} \u2192 ${expectedDate}`);
      return { ok: true, msg: `${poId} \u9884\u8BA1\u5230\u8D27\u65E5\u5DF2\u6539\u4E3A ${expectedDate}` };
    },
    // 标记已跟催 / 记录沟通日志（不占主表列，回看时展开日志）
    markPurchaseFollowed(poId, { status = "\u5DF2\u8DDF\u50AC", note = "" } = {}) {
      const po = this.db.purchases.find((p) => p.id === poId);
      if (!po) return { ok: false, msg: "\u91C7\u8D2D\u5355\u4E0D\u5B58\u5728" };
      po.followStatus = status;
      po.lastFollowDate = this.today();
      po.followLogs = [...po.followLogs || [], {
        date: this.today(),
        status,
        note: note || "\u5DF2\u8DDF\u50AC\u4F9B\u5E94\u5546\u786E\u8BA4\u5230\u8D27",
        operator: this.currentOperator
      }];
      this.persist();
      this.addLog("info", `\u91C7\u8D2D\u5355 ${poId} \u8DDF\u50AC\uFF1A${status}${note ? "\uFF08" + note + "\uFF09" : ""}`);
      return { ok: true, msg: `${poId} \u5DF2\u8BB0\u5F55\u300C${status}\u300D` };
    },
    // 采购单状态按「已收 − 已退 vs 订单量」判定：未收齐→部分收货；收齐后退货/净额不足→已退货；无未清→已完成/已关闭
    refreshPurchaseStatus(po) {
      if (!po || po.status === "cancel") return po?.status || "cancel";
      const open = (po.lines || []).reduce((s, l) => s + purchaseLineOpen(l), 0);
      const ordered = (po.lines || []).reduce((s, l) => s + Number(l.orderedQty ?? l.qty), 0);
      const received = (po.lines || []).reduce((s, l) => s + Number(l.receivedQty ?? l.qty), 0);
      const returned = (po.lines || []).reduce((s, l) => s + Number(l.returnedQty || 0), 0);
      const closed = (po.lines || []).some((l) => Number(l.closedQty || 0) > 0);
      if (open > 0) po.status = received >= ordered ? "returned" : "partial";
      else po.status = closed ? "closed" : returned > 0 ? "returned" : "done";
      return po.status;
    },
    // 某收货单每行在质检区「未上架、未退回」的实时可退余量（按来源单/批次追踪）
    purchaseReturnableOf(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t || t.status !== "done") return [];
      return (t.lines || []).map((l) => {
        const ordered = Number(l.orderedQty ?? l.qty);
        const received = Number(l.receivedQty ?? ordered);
        const alreadyReturned = this.db.purchaseReturns.filter((r) => r.transferId === transferId && r.productId === l.productId).reduce((s, r) => s + Number(r.qty || 0), 0);
        const stock = this.db.stocks.filter((s) => s.productId === l.productId && s.locationId === t.to && (s.sourceDoc || "") === (t.id || "")).reduce((s, r) => s + r.qty, 0);
        return {
          productId: l.productId,
          received,
          alreadyReturned,
          qaQty: stock,
          poLineIndex: l.poLineIndex,
          poId: l.poId,
          price: l.price,
          remaining: Math.max(0, Math.min(received - alreadyReturned, stock))
        };
      });
    },
    // 验证收货：按实收量进货检区（此时不进可售库存）；客户退货支持质检结论分支
    validateReceipt(transferId, qcResult, responsible, qcNote, options = {}) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u6536\u8D27\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u4E0D\u80FD\u9A8C\u8BC1` };
      const isCustomerReturn = t.from === "\u5BA2\u6237";
      const inputLines = Array.isArray(options.inputLines) ? options.inputLines : null;
      const lines = (t.lines || []).map((l, idx) => {
        const input = inputLines?.[idx] || inputLines?.find((x) => x.productId === l.productId);
        const qty = Number(input ? input.receivedQty : l.receivedQty ?? l.qty);
        return {
          ...l,
          orderedQty: Number(l.orderedQty ?? l.qty),
          receivedQty: qty,
          qty
        };
      });
      if (lines.some((l) => l.qty < 0 || !Number.isFinite(l.qty))) {
        return { ok: false, msg: "\u5B9E\u6536\u6570\u91CF\u5FC5\u987B\u4E3A\u975E\u8D1F\u6570\u5B57" };
      }
      if (!isCustomerReturn) {
        const excess = lines.find((l) => l.qty > l.orderedQty);
        if (excess && !options.confirmExcess) {
          return { ok: false, msg: `${this.productMap[excess.productId]?.name || excess.productId} \u5B9E\u6536 ${excess.qty} \u8D85\u8FC7\u8BA2\u5355\u91CF ${excess.orderedQty}\uFF0C\u8BF7\u8D70\u5DEE\u5F02\u786E\u8BA4\u6216\u9000\u8D27\uFF0C\u4E0D\u5141\u8BB8\u9759\u9ED8\u5165\u5E93` };
        }
        if (lines.every((l) => l.qty === 0)) return { ok: false, msg: "\u5B9E\u6536\u6570\u91CF\u4E3A 0\uFF0C\u65E0\u53EF\u9A8C\u8BC1\u5165\u5E93\u7684\u8D27\u7269" };
      }
      const result = isCustomerReturn ? qcResult || t.qcResult || "\u826F\u54C1\u4E0A\u67B6" : "\u826F\u54C1\u4E0A\u67B6";
      t.qcResult = result;
      if (responsible) t.responsible = responsible;
      if (qcNote) t.note = [t.note, qcNote].filter(Boolean).join("\uFF1B");
      t.status = "done";
      t.lines = lines;
      const setReturnStatus = (status) => {
        const rows = this.db.saleReturns.filter((x) => x.id === t.id);
        for (const r of rows) {
          r.status = status;
          if (responsible) r.receiver = responsible;
          if (qcNote) r.qcNote = qcNote;
        }
        const saleId = rows[0]?.saleId;
        if (saleId) this.syncSaleStatus(saleId);
      };
      if (isCustomerReturn && result === "\u4E0D\u826F\u54C1\u62A5\u5E9F") {
        for (const l of lines) {
          this.addMove("in", l.productId, l.qty, "\u5BA2\u6237", "\u5E93\u5B58\u635F\u5931", "\u9000\u8D27\u62A5\u5E9F", t.id, t.date, qcNote || "\u9000\u8D27\u8D28\u68C0\u4E0D\u5408\u683C\u62A5\u5E9F");
        }
        setReturnStatus("\u5DF2\u62A5\u5E9F");
        this.persist();
        this.addLog("warning", `\u5BA2\u6237\u9000\u8D27 ${transferId} \u8D28\u68C0\u7ED3\u8BBA\uFF1A\u4E0D\u826F\u54C1\u62A5\u5E9F\uFF0C\u672A\u5165\u5E93`);
        return { ok: true, id: "\u5E93\u5B58\u635F\u5931", msg: "\u8D28\u68C0\u7ED3\u8BBA\uFF1A\u4E0D\u826F\u54C1\u62A5\u5E9F\uFF0C\u8D27\u8BB0\u5165\u300C\u5E93\u5B58\u635F\u5931\u300D\uFF0C\u672A\u8FDB\u5165\u53EF\u552E\u5E93\u5B58" };
      }
      for (const l of lines) this.increase(l.productId, t.to, l.qty, t.date, t.id);
      for (const l of lines) this.addMove("in", l.productId, l.qty, t.from, t.to, t.opType, t.id, t.date, isCustomerReturn ? `\u5BA2\u6237\u9000\u8D27\u9A8C\u6536\uFF1A${result}` : "\u6536\u5230\u6536\u8D27\u8D28\u68C0\u533A");
      if (!isCustomerReturn) {
        const po = this.db.purchases.find((p) => p.id === t.sourceDoc);
        if (po) {
          const used = /* @__PURE__ */ new Set();
          for (const l of lines) {
            const pl = matchPoLine(po, l, used);
            if (pl) {
              pl.orderedQty = Number(pl.orderedQty ?? pl.qty);
              pl.receivedQty = Number(pl.receivedQty || 0) + l.qty;
              pl.price = Number(pl.price ?? purchaseLinePrice(pl, this.productMap));
            }
          }
          this.refreshPurchaseStatus(po);
        }
      }
      if (isCustomerReturn && result === "\u9000\u4F9B\u5E94\u5546") {
        setReturnStatus("\u5F85\u9000\u4F9B\u5E94\u5546");
        this.persist();
        this.addLog("warning", `\u5BA2\u6237\u9000\u8D27 ${transferId} \u8D28\u68C0\u7ED3\u8BBA\uFF1A\u5F85\u9000\u4F9B\u5E94\u5546\uFF0C\u8D27\u5728 ${t.to}`);
        return { ok: true, id: t.id, msg: `\u6536\u8D27\u5B8C\u6210 \u2192 ${t.to}\uFF1B\u8D28\u68C0\u7ED3\u8BBA\u300C\u9000\u4F9B\u5E94\u5546\u300D\uFF0C\u53EF\u5728\u4E24\u6B65\u6536\u8D27\u9875\u9000\u56DE\u4F9B\u5E94\u5546\uFF08\u8BB0\u4E3A\u5BA2\u6237\u9000\u8D27\u540E\u7EED\u5904\u7406\uFF0C\u4E0D\u8BA1\u5165\u91C7\u8D2D\u9000\u8D27\u51B2\u51CF\u4E0E PO \u56DE\u5199\uFF09` };
      }
      if (isCustomerReturn) setReturnStatus("\u5DF2\u6536\u8D27");
      const putawayId = this.nextDoc(t.warehouse, "STOR");
      this.db.transfers.unshift({
        id: putawayId,
        opType: "\u4E0A\u67B6",
        warehouse: t.warehouse,
        from: t.to,
        to: `${t.warehouse}/\u5E93\u5B58`,
        sourceDoc: t.id,
        status: "ready",
        date: t.date,
        lines: lines.filter((l) => l.qty > 0).map((l) => ({ productId: l.productId, orderedQty: l.qty, receivedQty: l.qty, qty: l.qty }))
      });
      this.persist();
      const diffLines = !isCustomerReturn ? lines.filter((l) => l.qty < l.orderedQty) : [];
      const diffQty = diffLines.reduce((s, l) => s + (l.orderedQty - l.qty), 0);
      this.addLog("success", `\u6536\u8D27\u5355 ${transferId} \u9A8C\u8BC1\u5B8C\u6210\uFF0C\u5B9E\u6536 ${lines.reduce((s, l) => s + l.qty, 0)} \u4EF6\uFF0C\u81EA\u52A8\u751F\u6210\u4E0A\u67B6\u5355 ${putawayId}${diffQty ? `\uFF0C\u6B20\u6536 ${diffQty} \u4EF6` : ""}`);
      return {
        ok: true,
        id: putawayId,
        diffQty,
        diffLines,
        poId: !isCustomerReturn ? t.sourceDoc : "",
        msg: `\u6536\u8D27\u5B8C\u6210 \u2192 ${t.to}\uFF0C\u5B9E\u6536 ${lines.reduce((s, l) => s + l.qty, 0)} \u4EF6\uFF0C\u5DF2\u751F\u6210\u4E0A\u67B6\u5355 ${putawayId}${diffQty ? `\uFF08\u6B20\u6536 ${diffQty} \u4EF6\uFF0C\u5DEE\u989D\u7559\u5728 PO \u672A\u6E05\u91CF\uFF09` : ""}`
      };
    },
    // 欠单处理：为短收部分生成补收收货单 / 关闭剩余未清量
    createShortReceipt(receiptId, { mode = "reopen" } = {}) {
      const t = this.db.transfers.find((x) => x.id === receiptId);
      if (!t || t.status !== "done" || t.from === "\u5BA2\u6237") return { ok: false, msg: "\u53EA\u6709\u5DF2\u9A8C\u8BC1\u7684\u91C7\u8D2D\u6536\u8D27\u5355\u53EF\u5904\u7406\u6B20\u6536" };
      const shortLines = (t.lines || []).filter((l) => Number(l.orderedQty) > Number(l.qty)).map((l) => ({ productId: l.productId, orderedQty: Number(l.orderedQty) - Number(l.qty), receivedQty: Number(l.orderedQty) - Number(l.qty), qty: Number(l.orderedQty) - Number(l.qty), price: l.price, poLineIndex: l.poLineIndex }));
      if (!shortLines.length) return { ok: false, msg: "\u8BE5\u6536\u8D27\u5355\u65E0\u6B20\u6536\u6570\u91CF" };
      if (mode === "close") {
        const po = this.db.purchases.find((p) => p.id === t.sourceDoc);
        if (po) {
          const used = /* @__PURE__ */ new Set();
          for (const l of shortLines) {
            const pl = matchPoLine(po, l, used);
            if (pl) pl.closedQty = Number(pl.closedQty || 0) + l.qty;
          }
          this.refreshPurchaseStatus(po);
        }
        this.persist();
        this.addLog("warning", `\u6536\u8D27\u5355 ${receiptId} \u6B20\u6536 ${shortLines.reduce((s, l) => s + l.qty, 0)} \u4EF6\u5DF2\u5173\u95ED\u5269\u4F59\uFF0C\u4E0D\u518D\u8865\u6536`);
        return { ok: true, msg: "\u5DF2\u5173\u95ED\u5269\u4F59\u672A\u6E05\u91CF\uFF0C\u91C7\u8D2D\u5355\u4E0D\u518D\u63D0\u793A\u8865\u6536" };
      }
      const id = this.nextDoc(t.warehouse, "IN");
      this.db.transfers.unshift({
        id,
        opType: "\u6536\u8D27",
        warehouse: t.warehouse,
        from: "\u4F9B\u5E94\u5546",
        to: t.to,
        sourceDoc: t.sourceDoc,
        status: "ready",
        date: this.today(),
        lines: shortLines,
        note: `\u8865\u6536\u6B20\u5355\uFF08\u6E90\u81EA ${receiptId}\uFF09`
      });
      this.persist();
      this.addLog("info", `\u5DF2\u521B\u5EFA\u6B20\u5355 ${id}\uFF0C\u8865\u6536 ${shortLines.reduce((s, l) => s + l.qty, 0)} \u4EF6`);
      return { ok: true, id, msg: `\u5DF2\u521B\u5EFA\u6B20\u5355 ${id}\uFF0C\u53EF\u5728\u6536\u8D27\u9A8C\u6536\u540E\u8865\u6536` };
    },
    // 质检不合格：从收货质检区退回供应商（按来源收货单/批次追踪，回写采购单与退货金额）
    supplierReturn({ transferId, lines, date, reason }) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t || t.status !== "done") return { ok: false, msg: "\u53EA\u6709\u5DF2\u5B8C\u6210\u7684\u6536\u8D27\u5355\u624D\u80FD\u9000\u56DE" };
      const valid = (lines || []).filter((l) => Number(l.qty) > 0);
      if (!valid.length) return { ok: false, msg: "\u8BF7\u586B\u5199\u8981\u9000\u56DE\u7684\u6570\u91CF" };
      const returnable = this.purchaseReturnableOf(transferId);
      for (const l of valid) {
        const row = returnable.find((r) => r.productId === l.productId);
        if (!row) return { ok: false, msg: `${this.productMap[l.productId]?.name || l.productId} \u4E0D\u5C5E\u4E8E\u8BE5\u6536\u8D27\u5355` };
        if (Number(l.qty) > row.remaining) {
          return { ok: false, msg: `${this.productMap[l.productId]?.name || l.productId} \u8D85\u51FA\u53EF\u9000\u4F59\u91CF\uFF1A\u5B9E\u6536 ${row.received} \u4EF6\uFF0C\u5DF2\u9000 ${row.alreadyReturned} \u4EF6\uFF0C\u8D28\u68C0\u533A\u672A\u4E0A\u67B6\u4F59\u91CF ${row.qaQty} \u4EF6\uFF0C\u6700\u591A\u53EF\u9000 ${row.remaining} \u4EF6` };
        }
      }
      const wh = t.warehouse;
      const id = this.nextDoc(wh, "OUT");
      const d = date || this.today();
      const businessSource = t.from === "\u5BA2\u6237" ? "\u5BA2\u6237\u9000\u8D27" : "\u91C7\u8D2D";
      const poId = businessSource === "\u91C7\u8D2D" ? (t.lines || []).find((x) => x.poId)?.poId || (t.opType === "\u8D28\u91CF\u5F02\u5E38\u5355" ? "" : t.sourceDoc) : "";
      const po = poId ? this.db.purchases.find((p) => p.id === poId) : null;
      const used = /* @__PURE__ */ new Set();
      const returnLines = [];
      for (const l of valid) {
        this.increase(l.productId, "\u4F9B\u5E94\u5546", 0);
        let remain = Number(l.qty);
        const rows = this.db.stocks.filter((s) => s.productId === l.productId && s.locationId === t.to && (s.sourceDoc || "") === (t.id || ""));
        for (const row of rows) {
          if (remain <= 0) break;
          const take = Math.min(row.qty, remain);
          row.qty -= take;
          remain -= take;
        }
        let unmatched = Number(l.qty);
        for (const tl of t.lines || []) {
          if (tl.productId !== l.productId || unmatched <= 0) continue;
          const take = Math.min(unmatched, Number(tl.qty ?? tl.receivedQty ?? l.qty));
          const pl = po ? matchPoLine(po, { productId: l.productId, poLineIndex: tl.poLineIndex }, used) : null;
          const price = pl ? purchaseLinePrice(pl, this.productMap) : Number(tl.price ?? this.productMap[l.productId]?.price ?? 0);
          this.addMove(
            "out",
            l.productId,
            take,
            t.to,
            "\u4F9B\u5E94\u5546",
            "\u4EA4\u8D27\u5355",
            id,
            d,
            reason || (businessSource === "\u5BA2\u6237\u9000\u8D27" ? "\u5BA2\u6237\u9000\u8D27\u8F6C\u9000\u4F9B\u5E94\u5546" : "\u8D28\u68C0\u4E0D\u5408\u683C\u9000\u4F9B\u5E94\u5546\uFF08\u4EA4\u8D27\u5355\u9000\u8D27\u7C7B\u578B\uFF09")
          );
          this.db.purchaseReturns.unshift({
            id,
            transferId,
            poId: pl?.id || "",
            productId: l.productId,
            qty: take,
            price,
            amount: take * price,
            date: d,
            reason,
            businessSource,
            sourceDoc: tl.sourceDoc || ""
          });
          if (pl) pl.returnedQty = Number(pl.returnedQty || 0) + take;
          returnLines.push({ productId: l.productId, qty: take, poId: pl?.id || "", price, poLineIndex: tl.poLineIndex });
          unmatched -= take;
        }
      }
      if (po) this.refreshPurchaseStatus(po);
      this.db.transfers.unshift({
        id,
        opType: "\u4EA4\u8D27\u5355",
        warehouse: wh,
        from: t.to,
        to: "\u4F9B\u5E94\u5546",
        sourceDoc: `\u9000\u56DE${t.id}`,
        status: "done",
        date: d,
        businessSource,
        poId: po?.id || "",
        lines: returnLines,
        note: reason
      });
      const putaway = this.db.transfers.find((x) => x.opType === "\u4E0A\u67B6" && x.sourceDoc === t.id && x.status !== "done");
      if (putaway) {
        for (const l of valid) {
          const pl = putaway.lines.find((x) => x.productId === l.productId);
          if (pl) {
            pl.qty = Math.max(0, pl.qty - l.qty);
            pl.orderedQty = pl.qty;
            pl.receivedQty = pl.qty;
          }
        }
        putaway.lines = putaway.lines.filter((x) => x.qty > 0);
      }
      this.persist();
      const label = businessSource === "\u5BA2\u6237\u9000\u8D27" ? "\u5BA2\u6237\u9000\u8D27\u8F6C\u9000\u4F9B\u5E94\u5546" : "\u91C7\u8D2D\u9000\u8D27";
      this.addLog("warning", `${label} ${id}\uFF1A\u4ECE ${t.to} \u9000\u56DE\u4F9B\u5E94\u5546 ${valid.reduce((s, l) => s + Number(l.qty), 0)} \u4EF6${po ? `\uFF0C\u91C7\u8D2D\u5355 ${po.id} \u5DF2\u51B2\u51CF` : ""}${putaway ? "\uFF0C\u4E0A\u67B6\u5355\u5DF2\u540C\u6B65\u51CF\u91CF" : ""}`);
      return { ok: true, id, msg: `${label} ${id} \u5DF2\u5B8C\u6210\uFF0C\u8D27\u4ECE\u6536\u8D27\u8D28\u68C0\u533A\u9000\u56DE\u4F9B\u5E94\u5546${po ? `\uFF0C\u91C7\u8D2D\u5355 ${po.id} \u5DF2\u56DE\u5199` : "\uFF08\u4E0D\u8BA1\u5165\u91C7\u8D2D\u9000\u8D27\u51B2\u51CF\u4E0E PO \u56DE\u5199\uFF09"}` };
    },
    // 取消采购单：仅当尚无实收或所有关联收货/上架单均未完成时可用
    cancelPurchase(poId) {
      const po = this.db.purchases.find((p) => p.id === poId);
      if (!po) return { ok: false, msg: "\u91C7\u8D2D\u5355\u4E0D\u5B58\u5728" };
      if (po.status === "cancel") return { ok: false, msg: "\u91C7\u8D2D\u5355\u5DF2\u53D6\u6D88" };
      if ((po.lines || []).some((l) => Number(l.receivedQty ?? 0) > 0)) {
        return { ok: false, msg: "\u5DF2\u6709\u8D27\u7269\u9A8C\u6536\uFF0C\u4E0D\u80FD\u53D6\u6D88\u91C7\u8D2D\u5355\uFF1B\u8BF7\u8D70\u91C7\u8D2D\u9000\u8D27\u6D41\u7A0B" };
      }
      const docs = this.db.transfers.filter((t) => t.sourceDoc === poId || this.db.transfers.find((x) => x.id === t.sourceDoc)?.sourceDoc === poId);
      if (docs.some((t) => t.status === "done")) return { ok: false, msg: "\u5DF2\u6709\u5B8C\u6210\u7684\u5173\u8054\u4F5C\u4E1A\u5355\uFF0C\u4E0D\u80FD\u53D6\u6D88\u91C7\u8D2D\u5355" };
      for (const t of docs) t.status = "cancel";
      po.status = "cancel";
      this.persist();
      this.addLog("warning", `\u91C7\u8D2D\u5355 ${poId} \u5DF2\u53D6\u6D88\uFF0C${docs.length} \u5F20\u5173\u8054\u5355\u636E\u540C\u6B65\u53D6\u6D88`);
      return { ok: true, msg: `\u91C7\u8D2D\u5355 ${poId} \u5DF2\u53D6\u6D88\uFF0C${docs.length} \u5F20\u5173\u8054\u5355\u636E\u540C\u6B65\u53D6\u6D88` };
    },
    // 上架后发现质量问题：库存货位 → 收货质检区，之后可由采购发起采购退货
    qualityReturnFromStock({ productId, fromLocation, qty, reason, date }) {
      const q = Number(qty);
      if (!productId || !fromLocation || !q || q <= 0) return { ok: false, msg: "\u8BF7\u9009\u62E9\u4EA7\u54C1\u3001\u5E93\u5B58\u8D27\u4F4D\u5E76\u586B\u5199\u6570\u91CF" };
      const loc = this.locationMap[fromLocation];
      if (!loc || loc.type !== "\u5185\u90E8" || !fromLocation.includes("/\u5E93\u5B58")) {
        return { ok: false, msg: "\u53EA\u80FD\u4ECE\u5E93\u5B58\u8D27\u4F4D\u53D1\u8D77\u4E0A\u67B6\u540E\u8D28\u91CF\u5F02\u5E38\u9000\u8D27" };
      }
      const rows = this.db.stocks.filter((s) => s.productId === productId && s.locationId === fromLocation && s.qty > 0).sort((a, b) => (b.sourceDoc ? 1 : 0) - (a.sourceDoc ? 1 : 0) || (a.batch || "").localeCompare(b.batch || ""));
      const free = rows.reduce((sum, s) => sum + Math.max(0, s.qty - (s.reserved || 0)), 0);
      if (free < q) {
        return { ok: false, msg: `${this.productMap[productId]?.name} \u5728\u8BE5\u8D27\u4F4D\u672A\u9884\u7559\u5E93\u5B58\u4E0D\u8DB3\uFF1A${free}` };
      }
      const wh = loc.warehouse;
      const qcLoc = `${wh}/\u6536\u8D27\u8D28\u68C0\u533A`;
      const id = this.nextDoc(wh, "QA");
      const d = date || this.today();
      let remain = q;
      const qaLines = [];
      for (const s of rows) {
        if (remain <= 0) break;
        const take = Math.min(remain, Math.max(0, s.qty - (s.reserved || 0)));
        s.qty -= take;
        remain -= take;
        const srcPoId = s.poId || (this.db.purchases.some((p) => p.id === s.sourceDoc) ? s.sourceDoc : this.db.transfers.find((t) => t.id === s.sourceDoc)?.sourceDoc) || "";
        const po = srcPoId ? this.db.purchases.find((p) => p.id === srcPoId) : null;
        const pl = po?.lines?.find((x) => x.productId === productId && Number(x.receivedQty ?? x.qty) > Number(x.returnedQty || 0)) || po?.lines?.find((x) => x.productId === productId);
        const poLineIndex = po && pl ? po.lines.indexOf(pl) : void 0;
        const price = pl ? purchaseLinePrice(pl, this.productMap) : Number(this.productMap[productId]?.price ?? 0);
        const key = `${srcPoId}|${price}|${s.sourceDoc || ""}`;
        const exist = qaLines.find((x) => x.key === key);
        if (exist) exist.qty += take;
        else qaLines.push({ key, productId, qty: take, poId: po?.id || "", price, poLineIndex, sourceDoc: s.sourceDoc || "" });
      }
      this.increase(productId, qcLoc, q, d, id);
      this.addMove("transfer", productId, q, fromLocation, qcLoc, "\u8D28\u91CF\u5F02\u5E38\u5355", id, d, reason || "\u4E0A\u67B6\u540E\u53D1\u73B0\u8D28\u91CF\u95EE\u9898\uFF0C\u8F6C\u8D28\u68C0\u533A\u5F85\u91C7\u8D2D\u9000\u8D27");
      const firstPo = qaLines.find((x) => x.poId);
      this.db.transfers.unshift({
        id,
        opType: "\u8D28\u91CF\u5F02\u5E38\u5355",
        warehouse: wh,
        from: fromLocation,
        to: qcLoc,
        sourceDoc: "\u8D28\u91CF\u5F02\u5E38\u8F6C\u8D28\u68C0",
        poId: firstPo?.poId || "",
        businessSource: firstPo ? "\u91C7\u8D2D" : "\u5BA2\u6237\u9000\u8D27",
        status: "done",
        date: d,
        lines: qaLines.map(({ key, ...rest }) => rest),
        note: reason || "\u4E0A\u67B6\u540E\u53D1\u73B0\u8D28\u91CF\u95EE\u9898"
      });
      this.persist();
      this.addLog("warning", `\u8D28\u91CF\u5F02\u5E38\u5355 ${id}\uFF1A${this.productMap[productId]?.name}\xD7${q} \u7531 ${fromLocation} \u8F6C\u81F3 ${qcLoc}${firstPo ? `\uFF0C\u7EE7\u627F\u91C7\u8D2D\u5355 ${firstPo.poId} \u6210\u4EA4\u4EF7` : ""}\uFF0C\u53EF\u53D1\u8D77\u91C7\u8D2D\u9000\u8D27`);
      return { ok: true, id, msg: `\u5DF2\u5C06 ${q} \u4EF6\u8F6C\u81F3 ${qcLoc}${firstPo ? `\uFF08\u7EE7\u627F ${firstPo.poId} \u6210\u4EA4\u4EF7\uFF09` : ""}\uFF0C\u53EF\u5728\u300C\u4E24\u6B65\u6536\u8D27\u300D\u9875\u53D1\u8D77\u91C7\u8D2D\u9000\u8D27` };
    },
    // 验证上架：按上架规则把货从质检区放到货位
    validatePutaway(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u4E0A\u67B6\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u4E0D\u80FD\u9A8C\u8BC1` };
      const rcDoc = this.db.transfers.find((x) => x.id === t.sourceDoc);
      const poId = rcDoc?.from === "\u5BA2\u6237" ? "" : rcDoc?.sourceDoc || (this.db.purchases.some((p) => p.id === t.sourceDoc) ? t.sourceDoc : "");
      const stockSource = poId || (rcDoc?.from === "\u5BA2\u6237" ? "\u5BA2\u6237\u9000\u8D27" : t.sourceDoc);
      const suggestions = [];
      for (const l of t.lines) {
        const s = this.suggestPutaway(l.productId, l.qty);
        suggestions.push({ productId: l.productId, qty: l.qty, locationId: s.locationId, reason: s.reason });
      }
      for (const s of suggestions) {
        const available = this.db.stocks.filter((x) => x.productId === s.productId && x.locationId === t.from).reduce((sum, x) => sum + x.qty, 0);
        if (available < s.qty) {
          return { ok: false, msg: `${this.productMap[s.productId]?.name || s.productId} \u5728 ${t.from} \u4EC5\u5269 ${available} \u4EF6\uFF0C\u65E0\u6CD5\u4E0A\u67B6 ${s.qty} \u4EF6` };
        }
      }
      for (const s of suggestions) {
        let remain = Number(s.qty);
        const candidates = this.db.stocks.filter((x) => x.productId === s.productId && x.locationId === t.from && x.qty > 0).sort((a, b) => ((b.sourceDoc || "") === (t.sourceDoc || "")) - ((a.sourceDoc || "") === (t.sourceDoc || "")) || (a.batch || "").localeCompare(b.batch || ""));
        for (const row of candidates) {
          if (remain <= 0) break;
          const take = Math.min(row.qty, remain);
          row.qty -= take;
          remain -= take;
        }
        if (remain > 0) return { ok: false, msg: `${this.productMap[s.productId]?.name || s.productId} \u5728 ${t.from} \u5E93\u5B58\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u4E0A\u67B6 ${s.qty} \u4EF6` };
        this.increase(s.productId, s.locationId, s.qty, this.today(), stockSource);
        this.addMove("in", s.productId, s.qty, t.from, s.locationId, "\u4E0A\u67B6", t.id, t.date, s.reason);
      }
      t.status = "done";
      t.suggestions = suggestions;
      const po = this.db.purchases.find((p) => p.id === t.sourceDoc) || this.db.purchases.find((p) => p.id === this.db.transfers.find((x) => x.id === t.sourceDoc)?.sourceDoc);
      if (po) this.refreshPurchaseStatus(po);
      const srcDoc = this.db.transfers.find((x) => x.id === t.sourceDoc);
      if (srcDoc?.from === "\u5BA2\u6237") {
        const returnRows = this.db.saleReturns.filter((x) => x.id === srcDoc.id);
        for (const r of returnRows) r.status = "\u5DF2\u4E0A\u67B6";
        const so = this.db.sales.find((s) => s.id === returnRows[0]?.saleId);
        if (so) {
          this.syncSaleStatus(so.id);
          this.addTimeline(so.id, "\u9000\u8D27\u9A8C\u6536\u4E0A\u67B6", `${t.id} \u9A8C\u6536\u4E0A\u67B6\u5B8C\u6210\uFF0C\u5E93\u5B58\u6062\u590D\uFF0C\u8BA2\u5355\u7EC8\u6001\uFF1A${this.saleStatus(so.id)}`);
        }
      }
      this.persist();
      this.addLog("success", `\u4E0A\u67B6\u5355 ${transferId} \u9A8C\u8BC1\u5B8C\u6210\uFF0C${suggestions.length} \u884C\u6309\u4E0A\u67B6\u89C4\u5219\u5165\u5E93`);
      return { ok: true, suggestions, msg: "\u4E0A\u67B6\u5B8C\u6210\uFF0C\u8D27\u4F4D\u5E93\u5B58\u5DF2\u66F4\u65B0" };
    },
    // ===== 销售：出库路线（P3 第 5 章）+ 三步发货 / 大件直发 + 部分发货回补 =====
    // 路线优先级：订单行 > 产品 > 产品类别 > 仓库默认（表头指定路线等价于对所有行指定订单行路线）
    resolveLineRoute(productId, warehouse, lineRoute, headerRoute) {
      const p = this.productMap[productId];
      const wh = warehouse || "BJ";
      const whDefault = wh === "BJ" ? "three_step" : "one_step";
      const bulk = this.deliveryRoutes.find((r) => r.code === "bulk_direct");
      let code = "", reason = "";
      if (headerRoute && headerRoute !== "auto") {
        code = headerRoute;
        reason = "\u8BA2\u5355\u8868\u5934\u6307\u5B9A";
      } else if (lineRoute && lineRoute !== "auto") {
        code = lineRoute;
        reason = "\u8BA2\u5355\u884C\u6307\u5B9A";
      } else if (p?.routeCode) {
        code = p.routeCode;
        reason = "\u4EA7\u54C1\u8DEF\u7EBF";
      } else if (bulk?.products?.includes(productId)) {
        code = "bulk_direct";
        reason = "\u4EA7\u54C1\u8DEF\u7EBF\uFF08\u5927\u4EF6\u76F4\u53D1\uFF09";
      } else if (bulk?.categories?.includes(p?.category)) {
        code = "bulk_direct";
        reason = "\u4EA7\u54C1\u7C7B\u522B\u8DEF\u7EBF\uFF08\u5927\u4EF6\u76F4\u53D1\uFF09";
      } else {
        code = whDefault;
        reason = "\u4ED3\u5E93\u9ED8\u8BA4\u8DEF\u7EBF";
      }
      const cfg = this.deliveryRoutes.find((r) => r.code === code) || this.deliveryRoutes.find((r) => r.code === whDefault);
      return { code: cfg.code, name: cfg.name, steps: cfg.steps, reason, desc: cfg.desc };
    },
    // 销售单履约统计：订单量 / 已交付 / 欠货 / 已退 / 红冲金额 / 路线
    saleOrderStats(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return null;
      const priceOf = (pid) => Number(so.lines?.find((l) => l.productId === pid)?.price ?? this.productMap[pid]?.price ?? 0);
      const delivered = {}, returned = {};
      for (const d of this.saleDocs(saleId).filter((x) => x.opType === "\u4EA4\u8D27\u5355" && x.status === "done" && x.to === "\u5BA2\u6237")) {
        for (const l of d.lines || []) delivered[l.productId] = (delivered[l.productId] || 0) + Number(l.receivedQty ?? l.qty);
      }
      for (const r of this.db.saleReturns.filter((x) => x.saleId === saleId)) {
        const doc = this.db.transfers.find((t) => t.id === r.id);
        if (doc?.status === "cancel") continue;
        returned[r.productId] = (returned[r.productId] || 0) + Number(r.qty || 0);
      }
      const orderQty = (so.lines || []).reduce((s, l) => s + Number(l.qty), 0);
      const deliveredQty = Object.values(delivered).reduce((s, v) => s + v, 0);
      const returnedQty = Object.values(returned).reduce((s, v) => s + v, 0);
      const orderAmount = (so.lines || []).reduce((s, l) => s + Number(l.qty) * priceOf(l.productId), 0);
      const deliveredAmount = Object.entries(delivered).reduce((s, [pid, q]) => s + q * priceOf(pid), 0);
      const returnAmount = Object.entries(returned).reduce((s, [pid, q]) => s + q * priceOf(pid), 0);
      const outstandingQty = (so.lines || []).reduce((s, l) => s + Math.max(0, Number(l.qty) - (delivered[l.productId] || 0)), 0);
      const routes = [...new Set((so.lines || []).map((l) => l.routeName || this.deliveryRoutes.find((r) => r.code === l.route)?.name || "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09"))];
      return {
        orderQty,
        deliveredQty,
        returnedQty,
        outstandingQty,
        orderAmount,
        deliveredAmount,
        returnAmount,
        netAmount: deliveredAmount - returnAmount,
        delivered,
        returned,
        routes,
        routeSummary: routes.join(" + ") + (routes.length > 1 ? "\uFF08\u6DF7\u5408\u8DEF\u7EBF\uFF09" : "")
      };
    },
    // 销售订单终态（含退货售后）：已确认/拣货中/…/部分发货/已交付/已交付（部分退货）/已退货/已取消
    saleStatus(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return "\u672A\u77E5";
      if (so.status === "cancel") return "\u5DF2\u53D6\u6D88";
      if (so.status === "draft") return "\u8BA2\u5355\u8349\u7A3F";
      const st = this.saleOrderStats(saleId);
      const base = this.saleDeliveryStatus(saleId);
      if (st.deliveredQty > 0 && st.returnedQty >= st.deliveredQty) return "\u5DF2\u9000\u8D27";
      if (st.returnedQty > 0) return base === "\u5DF2\u4EA4\u4ED8" ? "\u5DF2\u4EA4\u4ED8\uFF08\u90E8\u5206\u9000\u8D27\uFF09" : "\u90E8\u5206\u53D1\u8D27\uFF08\u90E8\u5206\u9000\u8D27\uFF09";
      return base;
    },
    // 同步销售单库内状态码，并把订单终态回写到关联退货单（退货单状态与订单终态一致）
    syncSaleStatus(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so || so.status === "cancel") return;
      const label = this.saleStatus(saleId);
      const base = this.saleDeliveryStatus(saleId);
      so.status = label === "\u5DF2\u9000\u8D27" ? "returned" : label.includes("\u90E8\u5206\u9000\u8D27") ? "partial_return" : base === "\u5DF2\u4EA4\u4ED8" ? "delivered" : base === "\u90E8\u5206\u53D1\u8D27" ? "partial" : "confirm";
      for (const r of this.db.saleReturns.filter((x) => x.saleId === saleId)) r.orderStatus = label;
    },
    // 校验销售单库存与客户信用（草稿确认 / 改单复用）
    validateSaleOrder(so, lines, excludeId = so.id) {
      if (Number(so.customer?.creditLimit) > 0) {
        const cust = this.customerMap[so.customerId];
        const openAmount = this.db.sales.filter((s) => s.id !== excludeId && s.customerId === so.customerId && !["done", "delivered", "returned", "partial_return", "cancel", "draft"].includes(s.status)).reduce((sum, s) => sum + (s.lines || []).reduce((a, l) => a + l.qty * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0), 0);
        const amount = lines.reduce((s, l) => s + Number(l.qty) * Number(l.price ?? this.productMap[l.productId]?.price ?? 0), 0);
        if (openAmount + amount > Number(cust.creditLimit)) {
          return { ok: false, msg: `\u8D85\u51FA\u5BA2\u6237\u8D4A\u9500\u989D\u5EA6\uFF1A\u989D\u5EA6 \xA5${cust.creditLimit}\uFF0C\u672A\u5B8C\u6210\u8BA2\u5355\u5360\u7528 \xA5${openAmount.toFixed(2)}\uFF0C\u672C\u6B21 \xA5${amount.toFixed(2)}` };
        }
      }
      for (const l of lines) {
        if (this.availableOf(l.productId, so.warehouse) < l.qty) {
          return { ok: false, msg: `${this.productMap[l.productId]?.name} \u5728${this.warehouseMap[so.warehouse]?.name}\u53EF\u7528\u5E93\u5B58\u4E0D\u8DB3\uFF1A\u8D27\u4F4D ${this.availableOf(l.productId, so.warehouse)}\uFF0C\u65E0\u6CD5\u4E0B\u5355 ${l.qty}` };
        }
      }
      return { ok: true };
    },
    // 新建销售单（draft=true 仅保存草稿，不预留、不生成单据）
    createSale({ customerId, warehouse, lines, date, promiseDate, note, customerDoc, shipContact, shipAddress, shipPhone, route, draft }) {
      if (!lines?.length) return { ok: false, msg: "\u8BF7\u81F3\u5C11\u6DFB\u52A0\u4E00\u884C\u9500\u552E\u660E\u7EC6" };
      if (lines.some((l) => !l.productId || l.qty <= 0)) return { ok: false, msg: "\u9500\u552E\u660E\u7EC6\u7684\u4EA7\u54C1\u6216\u6570\u91CF\u65E0\u6548" };
      if (lines.some((l) => l.price !== void 0 && Number(l.price) < 0)) return { ok: false, msg: "\u9500\u552E\u5355\u4EF7\u4E0D\u80FD\u4E3A\u8D1F\u6570" };
      const wh = warehouse || "BJ";
      const cust = this.customerMap[customerId];
      if (!cust) return { ok: false, msg: "\u8BF7\u9009\u62E9\u5BA2\u6237" };
      if (cust.status === "\u505C\u7528") return { ok: false, msg: `\u5BA2\u6237\u300C${cust.name}\u300D\u5DF2\u505C\u7528\uFF0C\u4E0D\u80FD\u4E0B\u5355` };
      const resolved = lines.map((l) => {
        const rp = this.resolveLineRoute(l.productId, wh, l.route, route);
        return {
          ...l,
          qty: Number(l.qty),
          price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0),
          route: rp.code,
          routeName: rp.name,
          routeReason: rp.reason
        };
      });
      const amount = resolved.reduce((s, l) => s + l.qty * l.price, 0);
      if (!draft) {
        const v = this.validateSaleOrder({ customerId, warehouse: wh, customer: cust }, resolved);
        if (!v.ok) return v;
      }
      const id = this.nextId("so");
      const routeSummary = [...new Set(resolved.map((l) => l.routeName))].join(" + ") + (new Set(resolved.map((l) => l.route)).size > 1 ? "\uFF08\u6DF7\u5408\u8DEF\u7EBF\uFF09" : "");
      this.db.sales.unshift({
        id,
        customerId,
        warehouse: wh,
        date: date || this.today(),
        promiseDate: promiseDate || date || this.today(),
        customerDoc,
        status: draft ? "draft" : "confirm",
        note,
        route: route || "auto",
        routeSummary,
        shipContact: shipContact || cust?.contact || "",
        shipAddress: shipAddress || cust?.address || "",
        shipPhone: shipPhone || cust?.phone || "",
        createdBy: this.currentOperator,
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        timeline: [{ at: (/* @__PURE__ */ new Date()).toISOString(), by: this.currentOperator, action: draft ? "\u4FDD\u5B58\u8BA2\u5355\u8349\u7A3F" : "\u521B\u5EFA\u5E76\u786E\u8BA4\u8BA2\u5355", detail: `\u91D1\u989D \xA5${amount.toFixed(2)}\uFF0C\u8DEF\u7EBF\uFF1A${routeSummary}${draft ? "" : `\uFF0C${this.db.reservationMode === "confirm" ? "\u786E\u8BA4\u65F6\u9884\u7559\u5E93\u5B58" : "\u672A\u9884\u7559"}`}` }],
        lines: resolved
      });
      if (draft) {
        this.persist();
        this.addLog("info", `\u9500\u552E\u8BA2\u5355\u8349\u7A3F ${id} \u5DF2\u4FDD\u5B58\uFF0C\u5F85\u786E\u8BA4\u540E\u751F\u6210\u53D1\u8D27\u5355\u636E`);
        return { ok: true, id, draft: true, msg: `\u9500\u552E\u8BA2\u5355\u8349\u7A3F ${id} \u5DF2\u4FDD\u5B58\uFF0C\u53EF\u5728\u8BA2\u5355\u5217\u8868\u70B9\u300C\u786E\u8BA4\u8BA2\u5355\u300D\u53D1\u8D27` };
      }
      const res = this.issueSaleDocuments(id);
      this.persist();
      this.addLog("success", `\u9500\u552E\u5355 ${id} \u5DF2\u786E\u8BA4\uFF0C\u8DEF\u7EBF\uFF1A${routeSummary}\uFF0C\u751F\u6210\u5355\u636E ${res.ids.join("\u3001")}`);
      return { ok: true, id, docIds: res.ids, msg: `\u9500\u552E\u5355 ${id} \u5DF2\u786E\u8BA4\uFF08${routeSummary}\uFF09\uFF0C\u751F\u6210 ${res.ids.join("\u3001")}` };
    },
    // 确认草稿订单：校验库存/信用 → 预留 → 按路线生成单据
    confirmSale(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return { ok: false, msg: "\u9500\u552E\u8BA2\u5355\u4E0D\u5B58\u5728" };
      if (so.status !== "draft") return { ok: false, msg: "\u53EA\u6709\u8349\u7A3F\u8BA2\u5355\u53EF\u786E\u8BA4" };
      const v = this.validateSaleOrder({ ...so, customer: this.customerMap[so.customerId] }, so.lines || []);
      if (!v.ok) return v;
      so.status = "confirm";
      const res = this.issueSaleDocuments(saleId);
      this.addTimeline(saleId, "\u786E\u8BA4\u8BA2\u5355", `\u6309\u8DEF\u7EBF\u751F\u6210 ${res.ids.join("\u3001")}`);
      this.persist();
      this.addLog("success", `\u9500\u552E\u5355 ${saleId} \u5DF2\u786E\u8BA4\uFF0C\u751F\u6210 ${res.ids.join("\u3001")}`);
      return { ok: true, id: saleId, docIds: res.ids, msg: `\u9500\u552E\u5355 ${saleId} \u5DF2\u786E\u8BA4\uFF0C\u751F\u6210 ${res.ids.join("\u3001")}` };
    },
    // 按行路线生成首步单据：三步发货 → 拣货单；大件直发/一步发货 → 交货单（库存→客户）
    issueSaleDocuments(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      const wh = so.warehouse;
      const d = so.date || this.today();
      if (this.db.reservationMode === "confirm") for (const l of so.lines) this.reserve(l.productId, l.qty, wh);
      const ids = [];
      const three = so.lines.filter((l) => l.route === "three_step");
      const direct = so.lines.filter((l) => l.route !== "three_step");
      if (three.length) {
        const pickId = this.nextDoc(wh, "PICK");
        this.db.transfers.unshift({
          id: pickId,
          opType: "\u62E3\u8D27",
          warehouse: wh,
          from: `${wh}/\u5E93\u5B58`,
          to: `${wh}/\u6253\u5305\u533A`,
          sourceDoc: saleId,
          status: this.db.reservationMode === "manual" ? "pending" : "ready",
          date: d,
          route: "three_step",
          routeName: "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09",
          lines: three.map((l) => ({ productId: l.productId, qty: l.qty }))
        });
        ids.push(pickId);
      }
      if (direct.length) {
        const outId = this.nextDoc(wh, "OUT");
        const r0 = this.resolveLineRoute(direct[0].productId, wh, direct[0].route);
        this.db.transfers.unshift({
          id: outId,
          opType: "\u4EA4\u8D27\u5355",
          warehouse: wh,
          from: `${wh}/\u5E93\u5B58`,
          to: "\u5BA2\u6237",
          sourceDoc: saleId,
          status: this.db.reservationMode === "manual" ? "pending" : "ready",
          date: d,
          route: r0.code,
          routeName: r0.name,
          directShip: true,
          lines: direct.map((l) => ({ productId: l.productId, qty: l.qty })),
          note: `${r0.name}\uFF1A\u4E00\u6B65\u51FA\u5E93`
        });
        ids.push(outId);
      }
      return { ok: true, ids };
    },
    // 订单变更（改交期 / 备注 / 客户单号 / 路线与数量，未发货前可改，全程留痕）
    changeSale(saleId, patch = {}) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return { ok: false, msg: "\u9500\u552E\u8BA2\u5355\u4E0D\u5B58\u5728" };
      if (so.status === "cancel") return { ok: false, msg: "\u5DF2\u53D6\u6D88\u8BA2\u5355\u4E0D\u80FD\u53D8\u66F4" };
      const changes = [];
      for (const k of ["promiseDate", "note", "customerDoc"]) {
        if (patch[k] !== void 0 && String(patch[k] ?? "") !== String(so[k] ?? "")) {
          changes.push(`${k === "promiseDate" ? "\u627F\u8BFA\u65E5\u671F" : k === "note" ? "\u5907\u6CE8" : "\u5BA2\u6237\u5355\u53F7"}\uFF1A${so[k] || "\u2014"} \u2192 ${patch[k] || "\u2014"}`);
          so[k] = patch[k];
        }
      }
      if (Array.isArray(patch.lines) && patch.lines.length) {
        const docs = this.saleDocs(saleId);
        if (docs.some((t) => t.status === "done")) return { ok: false, msg: "\u5DF2\u6709\u53D1\u8D27\u4F5C\u4E1A\u5B8C\u6210\uFF0C\u4E0D\u80FD\u518D\u4FEE\u6539\u8BA2\u5355\u660E\u7EC6/\u8DEF\u7EBF\uFF1B\u8BF7\u8D70\u9000\u8D27\u6216\u65B0\u8BA2\u5355" };
        const resolved = patch.lines.map((l) => {
          const rp = this.resolveLineRoute(l.productId, so.warehouse, l.route, patch.route ?? so.route);
          return { ...l, qty: Number(l.qty), price: Number(l.price ?? this.productMap[l.productId]?.price ?? 0), route: rp.code, routeName: rp.name, routeReason: rp.reason };
        });
        const v = this.validateSaleOrder({ ...so, customer: this.customerMap[so.customerId] }, resolved);
        if (!v.ok) return v;
        if (this.db.reservationMode === "confirm") for (const l of so.lines) this.unreserve(l.productId, l.qty, so.warehouse);
        so.lines = resolved;
        so.routeSummary = [...new Set(resolved.map((l) => l.routeName))].join(" + ") + (new Set(resolved.map((l) => l.route)).size > 1 ? "\uFF08\u6DF7\u5408\u8DEF\u7EBF\uFF09" : "");
        if (this.db.reservationMode === "confirm") for (const l of resolved) this.reserve(l.productId, l.qty, so.warehouse);
        for (const t of docs) t.status = "cancel";
        const issued = this.issueSaleDocuments(saleId);
        changes.push(`\u660E\u7EC6/\u8DEF\u7EBF\u53D8\u66F4\u4E3A ${so.routeSummary}\uFF0C\u91CD\u65B0\u751F\u6210 ${issued.ids.join("\u3001")}`);
      }
      if (!changes.length) return { ok: false, msg: "\u6CA1\u6709\u9700\u8981\u53D8\u66F4\u7684\u5B57\u6BB5" };
      this.addTimeline(saleId, "\u8BA2\u5355\u53D8\u66F4", changes.join("\uFF1B"));
      this.persist();
      this.addLog("info", `\u9500\u552E\u8BA2\u5355 ${saleId} \u53D8\u66F4\uFF1A${changes.join("\uFF1B")}`);
      return { ok: true, msg: `\u8BA2\u5355 ${saleId} \u5DF2\u53D8\u66F4\u5E76\u8BB0\u5F55\u65F6\u95F4\u7EBF` };
    },
    // 部分拣货与欠货回补：拣货数量可改，少于需求时生成欠货/回补拣货单（沿用未拣部分的预留）
    splitPick(transferId, lines) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t || t.opType !== "\u62E3\u8D27") return { ok: false, msg: "\u62E3\u8D27\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u53EA\u6709\u5C31\u7EEA\u7684\u62E3\u8D27\u5355\u53EF\u4FEE\u6539\u62E3\u8D27\u6570\u91CF` };
      const picked = [], backorder = [];
      for (const l of t.lines || []) {
        const input = (lines || []).find((x) => x.productId === l.productId);
        const q = input ? Number(input.qty) : Number(l.qty);
        if (!Number.isFinite(q) || q < 0) return { ok: false, msg: "\u62E3\u8D27\u6570\u91CF\u5FC5\u987B\u4E3A\u975E\u8D1F\u6570\u5B57" };
        if (q > Number(l.qty)) return { ok: false, msg: `${this.productMap[l.productId]?.name} \u672C\u6B21\u62E3\u8D27\u4E0D\u80FD\u8D85\u8FC7\u5355\u636E\u9700\u6C42 ${l.qty} \u4EF6` };
        if (q > 0) picked.push({ ...l, orderedQty: Number(l.qty), qty: q });
        if (q < Number(l.qty)) backorder.push({ ...l, orderedQty: Number(l.qty), qty: Number(l.qty) - q });
      }
      if (!picked.length) return { ok: false, msg: "\u672C\u6B21\u62E3\u8D27\u6570\u91CF\u4E0D\u80FD\u5168\u4E3A 0" };
      const backQty = backorder.reduce((s, l) => s + l.qty, 0);
      if (!backQty) return this.validatePick(transferId);
      const snapshot = { lines: deepClone(t.lines), partial: t.partial, backorderId: t.backorderId, note: t.note };
      const backId = this.nextDoc(t.warehouse, "PICK");
      this.db.transfers.unshift({
        id: backId,
        opType: "\u62E3\u8D27",
        warehouse: t.warehouse,
        from: t.from,
        to: t.to,
        sourceDoc: t.sourceDoc,
        status: this.db.reservationMode === "manual" ? "pending" : "ready",
        date: t.date,
        route: t.route || "three_step",
        routeName: t.routeName || "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09",
        backorder: true,
        note: `\u6B20\u8D27\u56DE\u8865\u5355\uFF08\u7531 ${t.id} \u90E8\u5206\u62E3\u8D27\u751F\u6210\uFF09`,
        lines: backorder
      });
      t.lines = picked;
      t.partial = true;
      t.backorderId = backId;
      t.note = `\u90E8\u5206\u62E3\u8D27\uFF0C\u6B20\u8D27 ${backQty} \u4EF6\uFF0C\u56DE\u8865\u5355 ${backId}`;
      const res = this.validatePick(transferId);
      if (!res.ok) {
        this.db.transfers = this.db.transfers.filter((x) => x.id !== backId);
        Object.assign(t, snapshot);
        return res;
      }
      this.addTimeline(t.sourceDoc, "\u90E8\u5206\u62E3\u8D27 / \u6B20\u8D27\u56DE\u8865", `${transferId} \u62E3 ${picked.reduce((s, l) => s + l.qty, 0)} \u4EF6\uFF0C\u6B20\u8D27 ${backQty} \u4EF6\u5DF2\u751F\u6210\u56DE\u8865\u5355 ${backId}`);
      return { ok: true, id: res.id, backorderId: backId, msg: `${res.msg}\uFF1B\u6B20\u8D27 ${backQty} \u4EF6\u5DF2\u751F\u6210\u56DE\u8865\u62E3\u8D27\u5355 ${backId}\uFF0C\u8865\u53D1\u5B8C\u8BA2\u5355\u81EA\u52A8\u8F6C\u300C\u5DF2\u4EA4\u4ED8\u300D` };
    },
    // 拣货：库存 → 打包区（按 FIFO 下架策略取货）
    validatePick(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u62E3\u8D27\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u9700\u5148\u9884\u7559\u5E93\u5B58` };
      const details = [];
      for (const l of t.lines) {
        if (this.db.reservationMode === "confirm") this.unreserve(l.productId, l.qty, t.warehouse);
        const res = this.deduct(l.productId, l.qty, { warehouse: t.warehouse, strategy: "fifo", useReserved: false });
        if (!res.ok) return { ok: false, msg: `${this.productMap[l.productId]?.name} \u5E93\u5B58\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u62E3\u8D27` };
        for (const d of res.detail) {
          this.increase(l.productId, t.to, d.qty, d.batch);
          this.addMove("out", l.productId, d.qty, d.locationId, t.to, "\u62E3\u8D27", t.id, t.date, `FIFO \u4ECE ${d.locationId} \u62E3\u8D27`);
        }
        details.push(...res.detail);
      }
      t.status = "done";
      t.pickDetails = details;
      const packId = this.nextDoc(t.warehouse, "PACK");
      this.db.transfers.unshift({
        id: packId,
        opType: "\u6253\u5305",
        warehouse: t.warehouse,
        from: t.to,
        to: `${t.warehouse}/\u51FA\u8D27\u533A`,
        sourceDoc: t.sourceDoc,
        fromPickId: t.id,
        status: "ready",
        date: t.date,
        route: t.route || "three_step",
        routeName: t.routeName || "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09",
        lines: deepClone(t.lines)
      });
      this.addTimeline(t.sourceDoc, "\u62E3\u8D27\u5B8C\u6210", `${transferId} \u2192 \u6253\u5305\u5355 ${packId}\uFF08FIFO\uFF09`);
      this.persist();
      this.addLog("success", `\u62E3\u8D27\u5355 ${transferId} \u5B8C\u6210\uFF08FIFO\uFF09\uFF0C\u751F\u6210\u6253\u5305\u5355 ${packId}`);
      return { ok: true, id: packId, msg: `\u62E3\u8D27\u5B8C\u6210\uFF0C\u751F\u6210\u6253\u5305\u5355 ${packId}` };
    },
    // 打包：打包区 → 出货区
    validatePack(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u6253\u5305\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u4E0D\u80FD\u9A8C\u8BC1` };
      const packageId = this.nextId("pack");
      for (const l of t.lines) {
        const row = this.db.stocks.find((s) => s.productId === l.productId && s.locationId === t.from);
        if (row && row.qty >= l.qty) row.qty -= l.qty;
        this.increase(l.productId, t.to, l.qty);
        this.addMove("out", l.productId, l.qty, t.from, t.to, "\u6253\u5305", t.id, t.date, `\u88C5\u5165\u5305\u88F9 ${packageId}`);
      }
      t.status = "done";
      t.packageId = packageId;
      const outId = this.nextDoc(t.warehouse, "OUT");
      this.db.transfers.unshift({
        id: outId,
        opType: "\u4EA4\u8D27\u5355",
        warehouse: t.warehouse,
        from: t.to,
        to: "\u5BA2\u6237",
        sourceDoc: t.sourceDoc,
        fromPackId: t.id,
        status: "ready",
        date: t.date,
        route: t.route || "three_step",
        routeName: t.routeName || "\u4E09\u6B65\u53D1\u8D27\uFF08\u62E3\u8D27\u2192\u6253\u5305\u2192\u4EA4\u8D27\uFF09",
        lines: deepClone(t.lines),
        packageId
      });
      this.addTimeline(t.sourceDoc, "\u6253\u5305\u5B8C\u6210", `${transferId} \u2192 \u5305\u88F9 ${packageId} \u2192 \u4EA4\u8D27\u5355 ${outId}`);
      this.persist();
      this.addLog("success", `\u6253\u5305\u5355 ${transferId} \u5B8C\u6210\uFF0C\u88C5\u5165 ${packageId}\uFF0C\u751F\u6210\u4EA4\u8D27\u5355 ${outId}`);
      return { ok: true, id: outId, msg: `\u6253\u5305\u5B8C\u6210\uFF08${packageId}\uFF09\uFF0C\u751F\u6210\u4EA4\u8D27\u5355 ${outId}` };
    },
    // 发货：出货区 → 客户；大件直发/一步发货为 库存 → 客户（FIFO 直接从货位出库并释放预留）
    validateDelivery(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u4EA4\u8D27\u5355\u4E0D\u5B58\u5728" };
      if (t.status !== "ready") return { ok: false, msg: `\u72B6\u6001\u4E3A\u300C${TRANSFER_STATUS[t.status]}\u300D\uFF0C\u4E0D\u80FD\u9A8C\u8BC1` };
      if (t.directShip || t.from === `${t.warehouse}/\u5E93\u5B58`) {
        for (const l of t.lines) {
          if (this.db.reservationMode === "confirm") this.unreserve(l.productId, l.qty, t.warehouse);
          const res = this.deduct(l.productId, l.qty, { warehouse: t.warehouse, strategy: "fifo", useReserved: false });
          if (!res.ok) return { ok: false, msg: `${this.productMap[l.productId]?.name} \u5E93\u5B58\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u6267\u884C${t.routeName || "\u5927\u4EF6\u76F4\u53D1"}` };
          for (const d of res.detail) {
            this.addMove("out", l.productId, d.qty, d.locationId, t.to, "\u4EA4\u8D27\u5355", t.id, t.date, `${t.routeName || "\u4E00\u6B65\u53D1\u8D27"}\uFF1A\u76F4\u63A5\u4ECE ${d.locationId} \u51FA\u5E93`);
          }
        }
      } else {
        for (const l of t.lines) {
          const row = this.db.stocks.find((s) => s.productId === l.productId && s.locationId === t.from);
          if (row && row.qty >= l.qty) row.qty -= l.qty;
          this.addMove("out", l.productId, l.qty, t.from, t.to, "\u4EA4\u8D27\u5355", t.id, t.date, "\u4EA4\u4ED8\u5BA2\u6237");
        }
      }
      t.status = "done";
      const so = this.db.sales.find((s) => s.id === t.sourceDoc);
      if (so) {
        this.syncSaleStatus(so.id);
        so.actualDeliveryDate = t.date || this.today();
        this.addTimeline(so.id, "\u4EA4\u8D27\u9A8C\u8BC1", `${transferId}\uFF08${t.routeName || "\u4E09\u6B65\u53D1\u8D27"}\uFF09\u5DF2\u51FA\u5E93\uFF0C\u8BA2\u5355\u72B6\u6001\uFF1A${this.saleStatus(so.id)}\uFF1B\u4E0D\u4EE3\u8868\u5BA2\u6237\u7B7E\u6536`);
      }
      this.persist();
      this.addLog("success", `\u4EA4\u8D27\u5355 ${transferId} \u5B8C\u6210\uFF08${t.routeName || "\u4E09\u6B65\u53D1\u8D27"}\uFF09\uFF0C\u8D27\u5DF2\u4EA4\u4ED8\u5BA2\u6237`);
      return { ok: true, msg: `\u53D1\u8D27\u5B8C\u6210\uFF0C\u9500\u552E\u8BA2\u5355\u72B6\u6001\uFF1A${so ? this.saleStatus(so.id) : "\u5DF2\u4EA4\u4ED8"}` };
    },
    // 销售单关联单据（含部分发货欠货回补单及打包/交货下游链路）
    saleDocs(saleId) {
      const ids = /* @__PURE__ */ new Set();
      const picks = this.db.transfers.filter((t) => t.opType === "\u62E3\u8D27" && t.sourceDoc === saleId);
      const packIds = this.db.transfers.filter((t) => t.opType === "\u6253\u5305" && (picks.some((p) => p.id === t.fromPickId || p.id === t.sourceDoc) || t.sourceDoc === saleId)).map((t) => t.id);
      for (const t of this.db.transfers) {
        if (t.sourceDoc === saleId || packIds.includes(t.id) || packIds.includes(t.fromPackId)) ids.add(t.id);
      }
      return this.db.transfers.filter((t) => ids.has(t.id));
    },
    // 销售订单交付状态（不含退货终态，退货见 saleStatus）
    saleDeliveryStatus(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return "\u672A\u77E5";
      if (so.status === "cancel") return "\u5DF2\u53D6\u6D88";
      if (so.status === "draft") return "\u8BA2\u5355\u8349\u7A3F";
      const docs = this.saleDocs(saleId);
      const delivered = {};
      for (const d of docs.filter((x) => x.opType === "\u4EA4\u8D27\u5355" && x.status === "done" && x.to === "\u5BA2\u6237")) {
        for (const l of d.lines || []) delivered[l.productId] = (delivered[l.productId] || 0) + Number(l.receivedQty ?? l.qty);
      }
      if (so.lines.every((l) => (delivered[l.productId] || 0) >= l.qty)) return "\u5DF2\u4EA4\u4ED8";
      if (so.lines.some((l) => (delivered[l.productId] || 0) > 0)) return "\u90E8\u5206\u53D1\u8D27";
      const pick = docs.find((x) => x.opType === "\u62E3\u8D27" && !["done", "cancel"].includes(x.status));
      const pack = docs.find((x) => x.opType === "\u6253\u5305" && !["done", "cancel"].includes(x.status));
      const out = docs.find((x) => x.opType === "\u4EA4\u8D27\u5355" && !["done", "cancel"].includes(x.status));
      if (out && ["ready", "pending"].includes(out.status)) return "\u5F85\u53D1\u8D27";
      if (pack && ["ready", "pending"].includes(pack.status)) return "\u5F85\u6253\u5305";
      if (pick && ["ready", "pending"].includes(pick.status)) return "\u62E3\u8D27\u4E2D";
      return "\u5DF2\u786E\u8BA4";
    },
    // 取消销售订单：尚未发生拣货/打包/交货（含部分发货）时整单取消，并释放预留、同步取消下游单据
    cancelSale(saleId) {
      const so = this.db.sales.find((s) => s.id === saleId);
      if (!so) return { ok: false, msg: "\u9500\u552E\u8BA2\u5355\u4E0D\u5B58\u5728" };
      if (so.status === "cancel") return { ok: false, msg: "\u9500\u552E\u8BA2\u5355\u5DF2\u53D6\u6D88" };
      const status = this.saleDeliveryStatus(saleId);
      if (["\u5DF2\u4EA4\u4ED8", "\u90E8\u5206\u53D1\u8D27"].includes(status)) {
        return { ok: false, msg: "\u5DF2\u6709\u8D27\u7269\u4EA4\u4ED8\u5BA2\u6237\uFF0C\u4E0D\u80FD\u53D6\u6D88\u8BA2\u5355\uFF0C\u8BF7\u8D70\u5BA2\u6237\u9000\u8D27\u6D41\u7A0B" };
      }
      const docs = this.saleDocs(saleId);
      if (docs.some((t) => t.status === "done")) {
        return { ok: false, msg: "\u5DF2\u6709\u62E3\u8D27/\u6253\u5305\u4F5C\u4E1A\u5B8C\u6210\uFF0C\u4E0D\u80FD\u6574\u5355\u53D6\u6D88\uFF1B\u8BF7\u5148\u53D6\u6D88\u672A\u9A8C\u8BC1\u5355\u636E\u6216\u8D70\u5BA2\u6237\u9000\u8D27" };
      }
      if (this.db.reservationMode === "confirm" && !docs.some((t) => t.opType === "\u62E3\u8D27" && t.status === "done")) {
        for (const l of so.lines) this.unreserve(l.productId, l.qty, so.warehouse);
      }
      for (const t of docs) t.status = "cancel";
      so.status = "cancel";
      this.addTimeline(saleId, "\u53D6\u6D88\u8BA2\u5355", `\u91CA\u653E\u9884\u7559\u5E93\u5B58\uFF0C${docs.length} \u5F20\u5173\u8054\u5355\u636E\u540C\u6B65\u53D6\u6D88`);
      this.persist();
      this.addLog("warning", `\u9500\u552E\u8BA2\u5355 ${saleId} \u5DF2\u53D6\u6D88\uFF0C\u91CA\u653E\u9884\u7559\u5E93\u5B58\uFF0C${docs.length} \u5F20\u5173\u8054\u5355\u636E\u540C\u6B65\u53D6\u6D88`);
      return { ok: true, msg: `\u9500\u552E\u8BA2\u5355 ${saleId} \u5DF2\u53D6\u6D88\uFF0C\u53EF\u7528\u5E93\u5B58\u5DF2\u91CA\u653E\uFF0C${docs.length} \u5F20\u5173\u8054\u5355\u636E\u540C\u6B65\u53D6\u6D88` };
    },
    // 手动预留 / 取消预留（对应 P3 预留策略）
    reserveTransfer(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t || !["pending", "ready"].includes(t.status)) return { ok: false, msg: "\u5355\u636E\u72B6\u6001\u4E0D\u5141\u8BB8\u9884\u7559" };
      for (const l of t.lines) if (!this.reserve(l.productId, l.qty, t.warehouse)) return { ok: false, msg: `${this.productMap[l.productId]?.name} \u5E93\u5B58\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u5168\u90E8\u9884\u7559` };
      t.status = "ready";
      this.persist();
      this.addLog("info", `${transferId} \u5DF2\u624B\u52A8\u9884\u7559\uFF0C\u8F6C\u4E3A\u5C31\u7EEA`);
      return { ok: true, msg: "\u9884\u7559\u6210\u529F\uFF0C\u5355\u636E\u5DF2\u5C31\u7EEA" };
    },
    unreserveTransfer(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u5355\u636E\u4E0D\u5B58\u5728" };
      for (const l of t.lines) this.unreserve(l.productId, l.qty);
      if (t.status === "ready") t.status = "pending";
      this.persist();
      this.addLog("info", `${transferId} \u5DF2\u53D6\u6D88\u9884\u7559`);
      return { ok: true, msg: "\u5DF2\u53D6\u6D88\u9884\u7559" };
    },
    toggleStar(transferId) {
      const i = this.db.starred.indexOf(transferId);
      if (i >= 0) this.db.starred.splice(i, 1);
      else this.db.starred.push(transferId);
      this.persist();
      return { ok: true };
    },
    setReservationMode(mode) {
      this.db.reservationMode = mode;
      this.persist();
      this.addLog("info", `\u9884\u7559\u65B9\u5F0F\u6539\u4E3A\uFF1A${{ confirm: "\u786E\u8BA4\u65F6", manual: "\u624B\u52A8", before: "\u8BA1\u5212\u65E5\u671F\u524D" }[mode]}`);
      return { ok: true };
    },
    // 客户退货：多行退货 + 累计退货≤已交付−已退 + 成交价红冲 + 待仓库验收上架
    customerReturn({ deliveryId, lines, date, reason, responsible }) {
      const d = this.db.transfers.find((x) => x.id === deliveryId);
      if (!d || d.opType !== "\u4EA4\u8D27\u5355" || d.status !== "done") return { ok: false, msg: "\u53EA\u6709\u5DF2\u5B8C\u6210\u7684\u4EA4\u8D27\u5355\u624D\u80FD\u5BA2\u6237\u9000\u8D27" };
      const rows = this.returnableOf(deliveryId);
      const valid = (lines || []).filter((l) => Number(l.qty) > 0);
      if (!valid.length) return { ok: false, msg: "\u8BF7\u586B\u5199\u8981\u9000\u56DE\u7684\u6570\u91CF" };
      const merged = {};
      for (const l of valid) merged[l.productId] = (merged[l.productId] || 0) + Number(l.qty);
      for (const [pid, qty] of Object.entries(merged)) {
        const row = rows.find((r) => r.productId === pid);
        if (!row) return { ok: false, msg: "\u6240\u9009\u4EA7\u54C1\u4E0D\u5C5E\u4E8E\u8BE5\u4EA4\u8D27\u5355" };
        if (qty > row.remaining) {
          return { ok: false, msg: `${this.productMap[pid]?.name || pid} \u8D85\u51FA\u53EF\u9000\u6570\u91CF\uFF1A\u5DF2\u4EA4\u4ED8 ${row.delivered} \u4EF6\uFF0C\u5DF2\u9000 ${row.returned} \u4EF6\uFF0C\u5269\u4F59\u53EF\u9000 ${row.remaining} \u4EF6` };
        }
      }
      const wh = d.warehouse;
      const rcId = this.nextDoc(wh, "IN");
      const rcLoc = `${wh}/\u6536\u8D27\u8D28\u68C0\u533A`;
      const so = this.db.sales.find((s) => s.id === d.sourceDoc) || this.db.sales.find((s) => this.saleDocs(s.id).some((x) => x.id === deliveryId));
      const priceOf = (pid) => Number(so?.lines?.find((l) => l.productId === pid)?.price ?? this.productMap[pid]?.price ?? 0);
      const opBy = responsible || this.currentOperator;
      const totalQty = valid.reduce((s, l) => s + Number(l.qty), 0);
      const totalAmount = valid.reduce((s, l) => s + Number(l.qty) * priceOf(l.productId), 0);
      for (const l of valid) {
        const price = priceOf(l.productId);
        this.db.saleReturns.unshift({
          id: rcId,
          deliveryId,
          saleId: so?.id || "",
          customerId: so?.customerId || "",
          productId: l.productId,
          qty: Number(l.qty),
          price,
          amount: Number(l.qty) * price,
          date: date || this.today(),
          reason: reason || "",
          applicant: opBy,
          responsible: opBy,
          receiver: "",
          status: "\u5F85\u6536\u8D27"
        });
      }
      this.db.transfers.unshift({
        id: rcId,
        opType: "\u6536\u8D27",
        warehouse: wh,
        from: "\u5BA2\u6237",
        to: rcLoc,
        sourceDoc: `\u9000\u56DE${deliveryId}`,
        status: "ready",
        date: date || this.today(),
        lines: valid.map((l) => ({ productId: l.productId, qty: Number(l.qty) })),
        note: reason || "\u5BA2\u6237\u9000\u8D27",
        applicant: opBy,
        responsible: "",
        qcResult: "\u826F\u54C1\u4E0A\u67B6"
      });
      if (so) {
        this.syncSaleStatus(so.id);
        this.addTimeline(so.id, "\u5BA2\u6237\u9000\u8D27\u7533\u8BF7", `${rcId} \u9000\u8D27 ${valid.length} \u884C / ${totalQty} \u4EF6\uFF0C\u7EA2\u51B2 \xA5${totalAmount.toFixed(2)}\uFF0C\u8BA2\u5355\u7EC8\u6001\uFF1A${this.saleStatus(so.id)}`);
      }
      this.persist();
      this.addLog("warning", `\u5BA2\u6237\u9000\u8D27\u5355 ${rcId}\uFF1A${valid.length} \u884C\u5171 ${totalQty} \u4EF6 / \xA5${totalAmount.toFixed(2)}\uFF0C\u5F85\u4ED3\u5E93\u9A8C\u8D27\u8D28\u68C0`);
      return { ok: true, id: rcId, msg: `\u9000\u8D27\u5355 ${rcId} \u5DF2\u751F\u6210\uFF08${valid.length} \u884C / ${totalQty} \u4EF6\uFF09\uFF0C\u8BA2\u5355\u72B6\u6001\uFF1A${so ? this.saleStatus(so.id) : "\u2014"}` };
    },
    // ===== 调拨：直接内部调拨（一张单，无中转）=====
    internalTransfer({ productId, qty, from, to, date, note }) {
      const q = Number(qty);
      if (!q || q <= 0) return { ok: false, msg: "\u8C03\u62E8\u6570\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
      if (!from || !to || from === to) return { ok: false, msg: "\u8BF7\u9009\u62E9\u4E0D\u540C\u7684\u6E90\u5E93\u4F4D\u4E0E\u76EE\u6807\u5E93\u4F4D" };
      if (this.qtyAt(productId, from) < q) return { ok: false, msg: `\u6E90\u5E93\u4F4D\u5E93\u5B58\u4E0D\u8DB3\uFF0C\u5F53\u524D\u4EC5 ${this.qtyAt(productId, from)}` };
      const wh = this.locationMap[from]?.warehouse || "BJ";
      const id = this.nextDoc(wh, "INT");
      const row = this.db.stocks.find((s) => s.productId === productId && s.locationId === from);
      row.qty -= q;
      this.increase(productId, to, q);
      this.addMove("out", productId, q, from, to, "\u5185\u90E8\u8C03\u62E8", id, date || this.today(), note || "\u76F4\u63A5\u5185\u90E8\u8C03\u62E8");
      this.db.transfers.unshift({
        id,
        opType: "\u5185\u90E8\u8C03\u62E8",
        warehouse: wh,
        from,
        to,
        sourceDoc: note || "",
        status: "done",
        date: date || this.today(),
        lines: [{ productId, qty: q }],
        note
      });
      this.persist();
      this.addLog("info", `\u5185\u90E8\u8C03\u62E8 ${id}\uFF1A${from} \u2192 ${to} \xD7${q}\uFF08\u65E0\u4E2D\u8F6C\uFF0C\u9A8C\u8BC1\u5373\u5230\uFF09`);
      return { ok: true, id, msg: `\u8C03\u62E8 ${id} \u5B8C\u6210\uFF1A${from} \u2192 ${to}` };
    },
    // ===== 跨仓补给（补货自）：经仓库间中转，多张单 =====
    replenish({ productId, qty, fromWarehouse, toWarehouse, date }) {
      const q = Number(qty);
      if (!q || q <= 0) return { ok: false, msg: "\u8865\u8D27\u6570\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
      if (fromWarehouse === toWarehouse) return { ok: false, msg: "\u6E90\u4ED3\u4E0E\u76EE\u6807\u4ED3\u4E0D\u80FD\u76F8\u540C" };
      const target = this.warehouseMap[toWarehouse];
      if (!target?.supplyFrom || target.supplyFrom !== fromWarehouse) {
        return { ok: false, msg: `${target?.name || toWarehouse} \u672A\u8BBE\u7F6E\u300C\u8865\u8D27\u81EA ${fromWarehouse}\u300D` };
      }
      if (this.availableOf(productId) < q) return { ok: false, msg: `${this.productMap[productId]?.name} \u53EF\u7528\u5E93\u5B58\u4E0D\u8DB3\uFF0C\u5F53\u524D\u4EC5 ${this.availableOf(productId)}` };
      const d = date || this.today();
      const pickId = this.nextDoc(fromWarehouse, "PICK");
      const packId = this.nextDoc(fromWarehouse, "PACK");
      const outId = this.nextDoc(fromWarehouse, "OUT");
      const inId = this.nextDoc(toWarehouse, "IN");
      const res = this.deduct(productId, q, { warehouse: fromWarehouse, strategy: "fifo" });
      if (!res.ok) return { ok: false, msg: `${this.productMap[productId]?.name} \u5728\u6E90\u4ED3\u5E93\u5B58\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u8865\u7ED9` };
      this.increase(productId, "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", q);
      this.addMove("out", productId, q, res.detail[0]?.locationId || `${fromWarehouse}/\u5E93\u5B58`, "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", "\u62E3\u8D27", pickId, d, `\u8865\u7ED9${target.name}`);
      this.db.transfers.unshift(
        { id: pickId, opType: "\u62E3\u8D27", warehouse: fromWarehouse, from: `${fromWarehouse}/\u5E93\u5B58`, to: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", sourceDoc: `${fromWarehouse}\u2192${toWarehouse}`, status: "done", date: d, lines: [{ productId, qty: q }] },
        { id: packId, opType: "\u6253\u5305", warehouse: fromWarehouse, from: `${fromWarehouse}/\u6253\u5305\u533A`, to: `${fromWarehouse}/\u51FA\u8D27\u533A`, sourceDoc: pickId, status: "done", date: d, lines: [{ productId, qty: q }] },
        { id: outId, opType: "\u4EA4\u8D27\u5355", warehouse: fromWarehouse, from: `${fromWarehouse}/\u51FA\u8D27\u533A`, to: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", sourceDoc: `${fromWarehouse}\u2192${toWarehouse}`, status: "done", date: d, lines: [{ productId, qty: q }] }
      );
      const transitRow = this.db.stocks.find((s) => s.productId === productId && s.locationId === "\u4ED3\u5E93\u95F4\u4E2D\u8F6C");
      if (transitRow) transitRow.qty -= q;
      this.increase(productId, `${toWarehouse}/\u5E93\u5B58`, q, d);
      this.addMove("in", productId, q, "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", `${toWarehouse}/\u5E93\u5B58`, "\u6536\u8D27", inId, d, `\u5317\u4EAC\u8865\u7ED9\u5230\u8FBE${target.name}`);
      this.db.transfers.unshift({ id: inId, opType: "\u6536\u8D27", warehouse: toWarehouse, from: "\u4ED3\u5E93\u95F4\u4E2D\u8F6C", to: `${toWarehouse}/\u5E93\u5B58`, sourceDoc: outId, status: "done", date: d, lines: [{ productId, qty: q }] });
      this.persist();
      this.addLog("success", `\u8DE8\u4ED3\u8865\u7ED9\u5B8C\u6210\uFF1A${fromWarehouse} \u2192 ${toWarehouse} \xD7${q}\uFF08\u7ECF\u4ED3\u5E93\u95F4\u4E2D\u8F6C\uFF0C4\u5F20\u5355\uFF09`);
      return { ok: true, ids: [pickId, packId, outId, inId], msg: `\u8865\u7ED9\u5B8C\u6210\uFF1A${fromWarehouse} \u2192 ${toWarehouse} \xD7${q}` };
    },
    // 取消调拨单：先判断原状态再释放预留，并同步下游单据与销售订单状态
    cancelTransfer(transferId) {
      const t = this.db.transfers.find((x) => x.id === transferId);
      if (!t) return { ok: false, msg: "\u5355\u636E\u4E0D\u5B58\u5728" };
      if (t.status === "done") return { ok: false, msg: "\u5DF2\u5B8C\u6210\u7684\u5355\u636E\u4E0D\u80FD\u53D6\u6D88\uFF0C\u8BF7\u8D70\u9000\u8D27\u6D41\u7A0B" };
      if (t.status === "cancel") return { ok: false, msg: "\u5355\u636E\u5DF2\u53D6\u6D88" };
      const prevStatus = t.status;
      const saleId = t.opType === "\u62E3\u8D27" || t.opType === "\u4EA4\u8D27\u5355" ? t.sourceDoc : this.db.transfers.find((x) => x.id === t.sourceDoc)?.sourceDoc;
      const so = this.db.sales.find((s) => s.id === saleId);
      const needUnreserve = prevStatus === "ready" && this.db.reservationMode === "confirm" && (t.opType === "\u62E3\u8D27" || t.directShip);
      t.status = "cancel";
      if (needUnreserve) {
        for (const l of t.lines) this.unreserve(l.productId, l.qty, t.warehouse);
      }
      let cascaded = 0;
      if (so) {
        const chain = /* @__PURE__ */ new Set([t.id]);
        if (t.opType === "\u62E3\u8D27") {
          for (const d of this.saleDocs(so.id)) {
            if (d.opType === "\u6253\u5305" && (d.fromPickId === t.id || !d.fromPickId && d.sourceDoc === t.sourceDoc)) chain.add(d.id);
          }
        } else if (t.opType === "\u6253\u5305") {
          for (const d of this.saleDocs(so.id)) {
            if (d.opType === "\u4EA4\u8D27\u5355" && d.fromPackId === t.id) chain.add(d.id);
          }
        }
        for (const d of this.saleDocs(so.id)) {
          if (chain.has(d.id) && !["done", "cancel"].includes(d.status)) {
            d.status = "cancel";
            cascaded++;
          }
        }
        const docs = this.saleDocs(so.id);
        if (docs.length && docs.every((x) => x.status === "cancel")) so.status = "cancel";
        else this.syncSaleStatus(so.id);
        this.addTimeline(so.id, "\u53D6\u6D88\u5173\u8054\u4F5C\u4E1A\u5355", `${transferId} \u5DF2\u53D6\u6D88${needUnreserve ? "\u5E76\u91CA\u653E\u9884\u7559" : ""}${cascaded ? `\uFF0C\u7EA7\u8054\u53D6\u6D88 ${cascaded} \u5F20\u4E0B\u6E38\u5355` : ""}\uFF0C\u8BA2\u5355\u72B6\u6001\uFF1A${this.saleStatus(so.id)}`);
      }
      this.persist();
      this.addLog("warning", `${transferId} \u5DF2\u53D6\u6D88${needUnreserve ? "\uFF0C\u9884\u7559\u5E93\u5B58\u5DF2\u91CA\u653E" : ""}${so ? `\uFF0C\u9500\u552E\u5355 ${so.id} \u72B6\u6001\uFF1A${this.saleStatus(so.id)}` : ""}`);
      return { ok: true, msg: `\u5355\u636E\u5DF2\u53D6\u6D88${needUnreserve ? "\uFF0C\u9884\u7559\u5E93\u5B58\u5DF2\u91CA\u653E" : ""}${cascaded ? `\uFF0C${cascaded} \u5F20\u4E0B\u6E38\u5355\u636E\u540C\u6B65\u53D6\u6D88` : ""}${so && so.status === "cancel" ? `\uFF0C\u9500\u552E\u5355 ${so.id} \u5DF2\u53D6\u6D88` : ""}` };
    },
    // ===== 库存直接操作（期初建账 / 盘点）=====
    directInbound({ productId, locationId, qty, date, note }) {
      if (!qty || qty <= 0) return { ok: false, msg: "\u6570\u91CF\u5FC5\u987B\u5927\u4E8E 0" };
      const loc = locationId || "BJ/\u5E93\u5B58";
      this.increase(productId, loc, qty, date || this.today());
      this.addMove("in", productId, Number(qty), "\u4F9B\u5E94\u5546", loc, "\u6536\u8D27", "DIRECT", date || this.today(), note || "\u671F\u521D\u5EFA\u8D26/\u76F4\u63A5\u5165\u5E93");
      this.persist();
      this.addLog("success", `\u65B0\u589E\u5E93\u5B58\uFF1A${this.productMap[productId]?.name} @${loc} +${qty}`);
      return { ok: true, msg: `\u65B0\u589E\u5E93\u5B58\u6210\u529F\uFF0C${loc} +${qty}` };
    },
    adjustStock(productId, locationId, delta, reason) {
      let row = this.db.stocks.find((s) => s.productId === productId && s.locationId === locationId);
      if (!row) {
        row = { productId, locationId, qty: 0, reserved: 0, batch: "" };
        this.db.stocks.push(row);
      }
      row.qty = Math.max(0, row.qty + Number(delta));
      this.addMove(delta >= 0 ? "in" : "out", productId, Math.abs(delta), delta >= 0 ? "\u5E93\u5B58\u635F\u5931" : locationId, delta >= 0 ? locationId : "\u5E93\u5B58\u635F\u5931", "\u76D8\u70B9", "ADJUST", this.today(), reason || "\u76D8\u70B9\u8C03\u6574");
      this.persist();
      this.addLog("info", `\u5E93\u5B58\u76D8\u70B9\uFF1A${this.productMap[productId]?.name} @${locationId} ${delta > 0 ? "+" : ""}${delta}`);
      return { ok: true, msg: "\u5E93\u5B58\u5DF2\u8C03\u6574" };
    },
    // ===== 基础档案 CRUD =====
    addProduct(data) {
      const id = this.nextMasterId("p", 4);
      this.products.unshift({ id: `KP-${id}`, image: "\u{1F4E6}", weight: 10, ...data });
      this.persist();
      this.addLog("success", `\u65B0\u589E\u7269\u6599 ${id}\uFF1A${data.name}`);
      return { ok: true, id: `KP-${id}`, msg: `\u7269\u6599 ${data.name} \u5DF2\u65B0\u589E` };
    },
    updateProduct(id, data) {
      const p = this.products.find((x) => x.id === id);
      if (!p) return { ok: false, msg: "\u7269\u6599\u4E0D\u5B58\u5728" };
      Object.assign(p, data);
      this.persist();
      this.addLog("info", `\u66F4\u65B0\u7269\u6599 ${id}`);
      return { ok: true, msg: "\u7269\u6599\u5DF2\u66F4\u65B0" };
    },
    deleteProduct(id) {
      const used = this.db.purchases.some((x) => x.lines?.some((l) => l.productId === id)) || this.db.sales.some((x) => x.lines?.some((l) => l.productId === id)) || this.db.stocks.some((x) => x.productId === id && x.qty > 0);
      if (used) return { ok: false, msg: "\u8BE5\u7269\u6599\u5DF2\u88AB\u5355\u636E\u6216\u5E93\u5B58\u5F15\u7528\uFF0C\u4E0D\u80FD\u5220\u9664" };
      this.products = this.products.filter((x) => x.id !== id);
      this.persist();
      return { ok: true, msg: "\u7269\u6599\u5DF2\u5220\u9664" };
    },
    addSupplier(data) {
      const id = this.nextMasterId("s", 3);
      this.suppliers.unshift({ id, ...data });
      this.persist();
      return { ok: true, id, msg: `\u4F9B\u5E94\u5546 ${data.name} \u5DF2\u65B0\u589E` };
    },
    updateSupplier(id, data) {
      const s = this.suppliers.find((x) => x.id === id);
      if (!s) return { ok: false, msg: "\u4F9B\u5E94\u5546\u4E0D\u5B58\u5728" };
      Object.assign(s, data);
      this.persist();
      return { ok: true, msg: "\u4F9B\u5E94\u5546\u5DF2\u66F4\u65B0" };
    },
    deleteSupplier(id) {
      if (this.db.purchases.some((x) => x.supplierId === id)) return { ok: false, msg: "\u8BE5\u4F9B\u5E94\u5546\u5DF2\u88AB\u91C7\u8D2D\u5355\u5F15\u7528\uFF0C\u4E0D\u80FD\u5220\u9664" };
      this.suppliers = this.suppliers.filter((x) => x.id !== id);
      this.persist();
      return { ok: true, msg: "\u5DF2\u5220\u9664" };
    },
    addCustomer(data) {
      const id = this.nextMasterId("c", 3);
      this.customers.unshift({ id, ...data });
      this.persist();
      return { ok: true, id, msg: `\u5BA2\u6237 ${data.name} \u5DF2\u65B0\u589E` };
    },
    updateCustomer(id, data) {
      const c = this.customers.find((x) => x.id === id);
      if (!c) return { ok: false, msg: "\u5BA2\u6237\u4E0D\u5B58\u5728" };
      Object.assign(c, data);
      this.persist();
      return { ok: true, msg: "\u5BA2\u6237\u5DF2\u66F4\u65B0" };
    },
    deleteCustomer(id) {
      if (this.db.sales.some((x) => x.customerId === id)) return { ok: false, msg: "\u8BE5\u5BA2\u6237\u5DF2\u88AB\u9500\u552E\u5355\u5F15\u7528\uFF0C\u4E0D\u80FD\u5220\u9664" };
      this.customers = this.customers.filter((x) => x.id !== id);
      this.persist();
      return { ok: true, msg: "\u5DF2\u5220\u9664" };
    },
    // ===== 仓库 / 库位 / 上架规则 CRUD =====
    addLocation(data) {
      const id = data.id || `${data.warehouse}/${data.name}`;
      if (this.locations.some((l) => l.id === id)) return { ok: false, msg: "\u5E93\u4F4D\u7F16\u53F7\u5DF2\u5B58\u5728" };
      this.locations.push({ id, parent: null, storageCategory: "", barcode: "", type: "\u5185\u90E8", ...data });
      this.persist();
      this.addLog("success", `\u65B0\u5EFA\u5E93\u4F4D ${id}`);
      return { ok: true, id, msg: `\u5E93\u4F4D ${id} \u5DF2\u521B\u5EFA` };
    },
    updateLocation(id, data) {
      const l = this.locations.find((x) => x.id === id);
      if (!l) return { ok: false, msg: "\u5E93\u4F4D\u4E0D\u5B58\u5728" };
      Object.assign(l, data);
      this.persist();
      return { ok: true, msg: "\u5E93\u4F4D\u5DF2\u66F4\u65B0" };
    },
    deleteLocation(id) {
      if (this.db.stocks.some((s) => s.locationId === id && s.qty > 0)) return { ok: false, msg: "\u8BE5\u5E93\u4F4D\u4ECD\u6709\u5E93\u5B58\uFF0C\u4E0D\u80FD\u5220\u9664" };
      if (this.locations.some((l) => l.parent === id)) return { ok: false, msg: "\u8BE5\u5E93\u4F4D\u4E0B\u8FD8\u6709\u5B50\u5E93\u4F4D\uFF0C\u4E0D\u80FD\u5220\u9664" };
      this.locations = this.locations.filter((l) => l.id !== id);
      this.persist();
      return { ok: true, msg: "\u5E93\u4F4D\u5DF2\u5220\u9664" };
    },
    addPutawayRule(data) {
      const id = this.nextId("r");
      this.putawayRules.push({ id, subLocation: "\u6700\u8FD1\u4F4D\u7F6E", storageCategory: "", priority: this.putawayRules.length + 1, ...data });
      this.persist();
      this.addLog("success", `\u65B0\u5EFA\u4E0A\u67B6\u89C4\u5219 ${id}`);
      return { ok: true, id, msg: `\u4E0A\u67B6\u89C4\u5219 ${id} \u5DF2\u521B\u5EFA` };
    },
    updatePutawayRule(id, data) {
      const r = this.putawayRules.find((x) => x.id === id);
      if (!r) return { ok: false, msg: "\u89C4\u5219\u4E0D\u5B58\u5728" };
      Object.assign(r, data);
      this.persist();
      return { ok: true, msg: "\u89C4\u5219\u5DF2\u66F4\u65B0" };
    },
    deletePutawayRule(id) {
      this.putawayRules = this.putawayRules.filter((r) => r.id !== id);
      this.persist();
      return { ok: true, msg: "\u89C4\u5219\u5DF2\u5220\u9664" };
    },
    // ===== 数据备份与恢复 =====
    exportData() {
      return JSON.stringify({
        app: APP_NAME,
        version: 3,
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        products: this.products,
        suppliers: this.suppliers,
        customers: this.customers,
        warehouses: this.warehouses,
        locations: this.locations,
        storageCategories: this.storageCategories,
        putawayRules: this.putawayRules,
        db: this.db
      }, null, 2);
    },
    importData(text) {
      try {
        const data = normalizeConfig(JSON.parse(text));
        if (!data.db || !Array.isArray(data.db.stocks) || !Array.isArray(data.db.transfers)) {
          return { ok: false, msg: "\u6587\u4EF6\u683C\u5F0F\u4E0D\u6B63\u786E\uFF1A\u7F3A\u5C11\u5E93\u5B58\u6216\u8C03\u62E8\u6570\u636E" };
        }
        this.products = Array.isArray(data.products) && data.products.length ? data.products : deepClone(products);
        this.suppliers = Array.isArray(data.suppliers) ? data.suppliers : deepClone(suppliers);
        this.customers = Array.isArray(data.customers) ? data.customers : deepClone(customers);
        this.warehouses = Array.isArray(data.warehouses) && data.warehouses.length ? data.warehouses : deepClone(warehouses);
        this.locations = Array.isArray(data.locations) && data.locations.length ? data.locations : deepClone(locations);
        this.storageCategories = Array.isArray(data.storageCategories) ? data.storageCategories : deepClone(storageCategories);
        this.putawayRules = Array.isArray(data.putawayRules) ? data.putawayRules : deepClone(putawayRules);
        this.db = mergeDB(data.db);
        this.persist();
        this.logs = [];
        this.addLog("success", `\u6570\u636E\u5BFC\u5165\u6210\u529F\uFF1A${this.db.transfers.length} \u5F20\u8C03\u62E8\u5355\u3001${this.db.moves.length} \u6761\u79FB\u52A8\u5386\u53F2`);
        return { ok: true, msg: `\u5BFC\u5165\u6210\u529F\uFF1A${this.db.transfers.length} \u5F20\u8C03\u62E8\u5355\u3001${this.db.moves.length} \u6761\u6D41\u6C34` };
      } catch (e) {
        return { ok: false, msg: "JSON \u89E3\u6790\u5931\u8D25\uFF1A" + e.message };
      }
    },
    // ===== 流程自检（覆盖 P3 全链路）=====
    runFlowTest() {
      const results = [
        { step: "1. \u591A\u4ED3\u4E0E\u5E93\u4F4D", ok: this.warehouses.length === 3 && this.locations.length >= 20, detail: `${this.warehouses.length} \u4E2A\u4ED3\u5E93 / ${this.locations.length} \u4E2A\u5E93\u4F4D\uFF0C\u5C42\u7EA7\u4E0E\u7C7B\u578B\u5B8C\u6574` },
        { step: "2. \u4E0A\u67B6\u89C4\u5219", ok: this.putawayRules.length === 5 && this.storageCategories.length === 4 && this.putawayRules.every((r) => !!r.storageCategory) && this.storageCategories.every((s) => Number(s.maxWeight) > 0), detail: `${this.putawayRules.length} \u6761\u4E0A\u67B6\u89C4\u5219\u7ED1\u5B9A ${this.storageCategories.length} \u4E2A\u5B58\u50A8\u7C7B\u522B\uFF08\u627F\u91CD/\u5BB9\u91CF/\u6DF7\u653E\u5B8C\u6574\uFF09` },
        { step: "3. \u4E24\u6B65\u6536\u8D27", ok: !!this.db.transfers.find((t) => t.opType === "\u6536\u8D27" && t.status === "done"), detail: "\u6536\u8D27 \u2192 \u6536\u8D27\u8D28\u68C0\u533A \u2192 \u4E0A\u67B6 \u2192 \u8D27\u4F4D" },
        { step: "4. \u4E09\u6B65\u53D1\u8D27", ok: ["\u62E3\u8D27", "\u6253\u5305", "\u4EA4\u8D27\u5355"].every((op) => this.db.transfers.some((t) => t.opType === op && t.status === "done")), detail: "\u62E3\u8D27 \u2192 \u6253\u5305 \u2192 \u4EA4\u8D27\u5355\u9010\u5F20\u751F\u6210" },
        { step: "5. \u8C03\u62E8\u72B6\u6001\u673A", ok: Object.keys(TRANSFER_STATUS).length === 6, detail: "\u8349\u7A3F/\u7B49\u5F85\u5176\u4ED6\u4F5C\u4E1A/\u6B63\u5728\u7B49\u5F85/\u5C31\u7EEA/\u5DF2\u5B8C\u6210/\u5DF2\u53D6\u6D88 \u516D\u6001" },
        { step: "6. \u9884\u7559\u7B56\u7565", ok: ["confirm", "manual", "before"].includes(this.db.reservationMode), detail: `\u5F53\u524D\u9884\u7559\u65B9\u5F0F\uFF1A${this.db.reservationMode}` },
        { step: "7. \u8DE8\u4ED3\u8865\u7ED9", ok: this.warehouseMap.GZ?.supplyFrom === "BJ", detail: "\u5E7F\u5DDE\u79D1\u666E\u57FA\u5730\u4ED3\u300C\u8865\u8D27\u81EA\u300D\u5317\u4EAC\u79D1\u666E\u5668\u6750\u4E3B\u4ED3\uFF0C\u7ECF\u4E2D\u8F6C\u5E93\u4F4D" },
        { step: "8. \u9000\u8D27\u6D41\u5411", ok: this.db.transfers.some((t) => t.opType === "\u4EA4\u8D27\u5355" && t.to === "\u4F9B\u5E94\u5546"), detail: "\u9000\u4F9B\u5E94\u5546\u7528\u4EA4\u8D27\u5355\u9000\u8D27\u7C7B\u578B BJ/OUT/\uFF08P3 \u7B2C3\u7AE0/\u7B2C7\u7AE0\uFF09\uFF0C\u754C\u9762\u663E\u793A\u300C\u91C7\u8D2D\u9000\u8D27\u300D\uFF1B\u5BA2\u6237\u9000\u56DE\u8D28\u68C0\u533A\u518D\u4E0A\u67B6" },
        { step: "9. \u5E93\u5B58\u62A5\u8868", ok: this.stockByLocation().length > 0 && this.moveAnalysis.length > 0, detail: "\u6309\u4F4D\u7F6E\u7EDF\u8BA1\u5E93\u5B58 + \u79FB\u52A8\u5206\u6790\u53EF\u7528" },
        { step: "10. \u6570\u636E\u6301\u4E45\u5316", ok: !!localStorage.getItem(STORAGE_KEY), detail: "localStorage \u8BFB\u5199\u6B63\u5E38\uFF0C\u5237\u65B0\u4FDD\u7559" }
      ];
      const passed = results.filter((r) => r.ok).length;
      this.addLog(passed === results.length ? "success" : "error", `\u6D41\u7A0B\u81EA\u68C0\uFF1A${passed}/${results.length} \u9879\u901A\u8FC7`);
      return { results, passed, total: results.length, allPass: passed === results.length };
    },
    resetData() {
      this.db = defaultDB();
      this.products = deepClone(products);
      this.suppliers = deepClone(suppliers);
      this.customers = deepClone(customers);
      this.warehouses = deepClone(warehouses);
      this.locations = deepClone(locations);
      this.storageCategories = deepClone(storageCategories);
      this.putawayRules = deepClone(putawayRules);
      this.persist();
      this.logs = [];
      this.addLog("info", "\u6F14\u793A\u6570\u636E\u5DF2\u91CD\u7F6E\u4E3A\u661F\u6CB3\u79D1\u666E 3 \u4ED3\u521D\u59CB\u72B6\u6001");
    }
  }
});
export {
  PURCHASE_STATUS,
  TRANSFER_STATUS,
  useErpStore
};
