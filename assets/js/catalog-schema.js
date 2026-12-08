export const catalogDefinitions = {
  resources: {
    title: "資源管理",
    publicTitle: "資源媒合",
    publicCollection: "publicResources",
    titleField: "name",
    fields: [
      { key: "cooperationStatus", label: "合作狀態", configurable: true },
      { key: "name", label: "單位名稱" },
      { key: "location", label: "地點", configurable: true },
      { key: "type", label: "類型", configurable: true },
      { key: "resourceProvided", label: "資源提供", configurable: true },
      { key: "contactPerson", label: "聯絡窗口" },
      { key: "email", label: "E-mail", link: "email" },
      { key: "line", label: "Line" },
      { key: "phone", label: "電話", link: "phone" },
      { key: "contactResult", label: "聯繫結果", configurable: true },
      { key: "website", label: "官網", link: "website" },
      { key: "notes", label: "備註", cls: "cell-message", type: "textarea" },
    ],
  },
  housing: {
    title: "房源管理",
    publicTitle: "宣教住宿",
    publicCollection: "publicHousing",
    titleField: "unitName",
    fields: [
      { key: "unitName", label: "住宿單位" },
      { key: "status", label: "房源狀態", configurable: true, type: "choice", choices: ["未接觸", "可代辦", "可跟進"] },
      { key: "contactPerson", label: "聯繫窗口" },
      {
        key: "region", label: "區域", configurable: true, type: "choice",
        choices: [
          "台北", "新北", "桃園", "新竹", "苗栗", "台中", "彰化", "南投", "雲林",
          "嘉義", "台南", "高雄", "屏東", "台東", "花蓮", "宜蘭", "基隆", "泰國", "美國", "全球",
        ],
      },
      { key: "fee", label: "收費", configurable: true, type: "choice", choices: ["有收費", "無收費"] },
      { key: "privateEntrance", label: "獨立門戶", configurable: true, type: "choice", choices: ["獨立", "同住", "是", "否", "未確認"] },
      { key: "cooking", label: "開伙", configurable: true, type: "choice", choices: ["可開", "不可", "是", "否", "未確認"] },
      {
        key: "roomType", label: "房型", configurable: true, type: "choice", multiple: true,
        choices: ["單身姐妹", "單身弟兄", "夫妻", "小家庭", "大家庭"],
      },
      { key: "notes", label: "備註", cls: "cell-message", type: "textarea" },
    ],
  },
};

export const catalogChoiceSeparator = /[,，、]/;

export function splitCatalogChoices(value) {
  return [...new Set(value.split(catalogChoiceSeparator).map(option => option.trim()).filter(Boolean))];
}
