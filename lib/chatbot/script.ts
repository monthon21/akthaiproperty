/**
 * Scripted (rule-based) chatbot about buying a home.
 * No AI: every answer below is fixed text. Edit the wording here.
 *
 * - Each node is one "screen" of the conversation: bot bubbles + reply buttons.
 * - `keywords` let typed questions jump to a node (simple substring match).
 * - Options may carry `search` to build up a property search (see ChatbotWidget).
 */

export type ChatLang = "th" | "en" | "zh";
export type L = Record<ChatLang, string>;

export interface SearchCriteria {
  deal?: "sell" | "rent"; // default sell
  propertyType?: string; // AssetType value, or undefined for all
  minPrice?: number;
  maxPrice?: number;
  /** target area: same district first, then same province */
  district?: string;
  province?: string;
  /** don't suggest the property the customer is already looking at */
  excludeCode?: string;
  /** "close to this property's price": ±NEAR_PRICE_RANGE around refPrice */
  near?: boolean;
  refPrice?: number;
}

/** "Close to this price" means within ±20%. */
export const NEAR_PRICE_RANGE = 0.2;

/** What a customer can ask about one property. */
export type AskKey =
  | "status" // available? / price
  | "bedrooms"
  | "bathrooms"
  | "size"
  | "parking"
  | "floors"
  | "specs" // all of the above
  | "location"
  | "similar"; // other properties in this area within budget

export interface ChatOption {
  label: L;
  /** id of the node to go to */
  next?: string;
  /** open a page instead (path without the /{lang} prefix, or a full URL) */
  href?: string;
  /** merged into the search criteria when picked */
  search?: SearchCriteria;
  /** look up this property code */
  lookupCode?: string;
  /** what to answer about it (default: status + price) */
  ask?: AskKey[];
}

export interface ChatNode {
  id: string;
  messages: L[];
  options: ChatOption[];
  keywords?: string[];
  /** when entered, run the property search with the collected criteria */
  runSearch?: boolean;
  /** when entered, the next typed message is read as a property code */
  askCode?: boolean;
  /** keyword score multiplier (default 1); lower = only wins when nothing more specific matches */
  weight?: number;
}

export const CONTACT = {
  phone: "082-444-8989",
  phoneHref: "tel:+66824448989",
  line: "@akthai59",
  lineHref: "https://line.me/R/ti/p/@akthai59",
};

export const BACK_TO_MENU: ChatOption = {
  label: { th: "« กลับเมนูหลัก", en: "« Main menu", zh: "« 返回主菜单" },
  next: "menu",
};

export const TALK_TO_STAFF: ChatOption = {
  label: { th: "คุยกับเจ้าหน้าที่", en: "Talk to our team", zh: "联系工作人员" },
  next: "contact",
};

export const MENU_OPTIONS: ChatOption[] = [
  { label: { th: "เช็คว่าง / ราคา จากรหัสทรัพย์", en: "Check availability / price by code", zh: "按房源编号查询状态/价格" }, next: "ask_code" },
  { label: { th: "ขั้นตอนการซื้อบ้าน", en: "How to buy a home", zh: "购房流程" }, next: "steps" },
  { label: { th: "ค่าใช้จ่ายวันโอน", en: "Transfer-day costs", zh: "过户费用" }, next: "costs" },
  { label: { th: "สินเชื่อบ้าน", en: "Home loans", zh: "房屋贷款" }, next: "loan" },
  { label: { th: "เอกสารที่ต้องเตรียม", en: "Documents needed", zh: "所需文件" }, next: "docs" },
  { label: { th: "ก่อนซื้อควรตรวจอะไร", en: "What to check before buying", zh: "购买前要检查什么" }, next: "inspect" },
  { label: { th: "ชาวต่างชาติซื้อได้ไหม", en: "Can foreigners buy?", zh: "外国人可以买吗？" }, next: "foreigner" },
  { label: { th: "🔎 หาทรัพย์ตามงบ (ซื้อ/เช่า)", en: "🔎 Find a property by budget", zh: "🔎 按预算找房（买/租）" }, next: "search_deal" },
  TALK_TO_STAFF,
];

export const NODES: Record<string, ChatNode> = {
  welcome: {
    id: "welcome",
    messages: [
      {
        th: "สวัสดีครับ 👋 ผมน้อง AK ผู้ช่วยเรื่องการซื้อบ้านของ AK Thai Property",
        en: "Hi 👋 I'm AK, the home-buying assistant of AK Thai Property.",
        zh: "您好 👋 我是 AK Thai Property 的购房助手 AK。",
      },
      {
        th: "เลือกหัวข้อด้านล่าง หรือพิมพ์คำถามมาได้เลยครับ",
        en: "Pick a topic below, or type your question.",
        zh: "请选择下面的主题，或直接输入您的问题。",
      },
    ],
    options: MENU_OPTIONS,
  },

  menu: {
    id: "menu",
    keywords: ["เมนู", "menu", "เริ่มใหม่", "start", "菜单"],
    messages: [
      {
        th: "อยากทราบเรื่องไหนครับ?",
        en: "What would you like to know?",
        zh: "您想了解哪方面？",
      },
    ],
    options: MENU_OPTIONS,
  },

  /** the full topic list ("คำถามอื่นๆ" from a page-specific menu) */
  menu_all: {
    id: "menu_all",
    messages: [
      {
        th: "เลือกหัวข้อที่อยากทราบได้เลยครับ",
        en: "Pick a topic:",
        zh: "请选择您想了解的主题：",
      },
    ],
    options: [...MENU_OPTIONS], // a copy, so it is never swapped for page questions
  },

  steps: {
    id: "steps",
    keywords: ["ขั้นตอน", "เริ่มต้น", "ซื้อยังไง", "ซื้ออย่างไร", "จอง", "มัดจำ", "step", "process", "how to buy", "deposit", "流程", "步骤", "定金"],
    messages: [
      {
        th: "ขั้นตอนการซื้อบ้านกับเรา โดยทั่วไปมีดังนี้ครับ\n1) เลือกทรัพย์ที่สนใจ แล้วนัดเข้าชมสถานที่จริง\n2) ตกลงราคาและเงื่อนไขกับผู้ขาย\n3) ทำสัญญาจะซื้อจะขาย และวางเงินมัดจำ\n4) ยื่นขอสินเชื่อกับธนาคาร (ถ้าซื้อด้วยสินเชื่อ) ทีมเราช่วยประสานให้\n5) ธนาคารประเมินราคาและอนุมัติวงเงิน\n6) นัดโอนกรรมสิทธิ์ที่สำนักงานที่ดิน ชำระส่วนที่เหลือ แล้วรับบ้าน",
        en: "Buying a home with us usually goes like this:\n1) Choose a property and book a viewing\n2) Agree on the price and terms with the seller\n3) Sign the sale agreement and pay the deposit\n4) Apply for a bank loan (if needed). Our team helps coordinate.\n5) The bank appraises the property and approves the loan\n6) Transfer ownership at the Land Office, pay the balance and get the keys",
        zh: "在我们这里购房的一般流程：\n1) 选择房源并预约实地看房\n2) 与卖方商定价格和条件\n3) 签订买卖预约合同并支付定金\n4) 向银行申请贷款（如需要），我们的团队协助对接\n5) 银行评估房产并批准贷款额度\n6) 在土地厅办理过户，支付尾款并收房",
      },
      {
        th: "เงินมัดจำและเงื่อนไขการคืนเงินจะเขียนไว้ในสัญญา ควรอ่านให้ละเอียดก่อนเซ็นนะครับ",
        en: "Deposit amounts and refund terms are set out in the contract, so read it carefully before signing.",
        zh: "定金金额和退款条件会写在合同中，签字前请仔细阅读。",
      },
    ],
    options: [
      { label: { th: "ค่าใช้จ่ายวันโอน", en: "Transfer-day costs", zh: "过户费用" }, next: "costs" },
      { label: { th: "เอกสารที่ต้องเตรียม", en: "Documents needed", zh: "所需文件" }, next: "docs" },
      { label: { th: "สินเชื่อบ้าน", en: "Home loans", zh: "房屋贷款" }, next: "loan" },
      BACK_TO_MENU,
    ],
  },

  costs: {
    id: "costs",
    keywords: ["ค่าใช้จ่าย", "ค่าโอน", "วันโอน", "ภาษี", "ค่าธรรมเนียม", "จดจำนอง", "cost", "fee", "tax", "transfer", "费用", "税", "过户"],
    messages: [
      {
        th: "ค่าใช้จ่ายหลักวันโอนที่สำนักงานที่ดิน (อัตราทั่วไป)\n• ค่าธรรมเนียมการโอน 2% ของราคาประเมิน\n• ค่าจดจำนอง 1% ของวงเงินกู้ (กรณีกู้ธนาคาร)\n• ภาษีธุรกิจเฉพาะ 3.3% (ถ้าผู้ขายถือครองไม่ถึง 5 ปี) หรืออากรแสตมป์ 0.5% แทน\n• ภาษีเงินได้หัก ณ ที่จ่ายของผู้ขาย",
        en: "Main costs on transfer day at the Land Office (standard rates):\n• Transfer fee: 2% of the appraised value\n• Mortgage registration: 1% of the loan amount (if you take a bank loan)\n• Specific business tax 3.3% (if the seller has owned it under 5 years), otherwise stamp duty 0.5%\n• The seller's withholding income tax",
        zh: "在土地厅过户当天的主要费用（一般税率）：\n• 过户费：评估价的 2%\n• 抵押登记费：贷款金额的 1%（如有银行贷款）\n• 特定营业税 3.3%（卖方持有不足 5 年），否则为印花税 0.5%\n• 卖方的预扣所得税",
      },
      {
        th: "ใครจ่ายส่วนไหน ขึ้นกับที่ตกลงกันในสัญญา และบางช่วงรัฐมีมาตรการลดค่าโอน/ค่าจดจำนอง สอบถามอัตราล่าสุดกับทีมงานได้เลยครับ",
        en: "Who pays which part depends on the contract. The government sometimes cuts transfer and mortgage fees, so ask our team for the current rates.",
        zh: "各项费用由谁支付取决于合同约定。政府有时会推出过户费和抵押费减免措施，最新费率请咨询我们的团队。",
      },
    ],
    options: [
      { label: { th: "สินเชื่อบ้าน", en: "Home loans", zh: "房屋贷款" }, next: "loan" },
      TALK_TO_STAFF,
      BACK_TO_MENU,
    ],
  },

  loan: {
    id: "loan",
    keywords: ["สินเชื่อ", "กู้", "ธนาคาร", "ดอกเบี้ย", "ผ่อน", "loan", "mortgage", "bank", "interest", "贷款", "银行", "利息", "月供"],
    messages: [
      {
        th: "เรามีพันธมิตรธนาคารหลายแห่ง และช่วยเดินเรื่องสินเชื่อให้ตั้งแต่เตรียมเอกสารจนอนุมัติครับ",
        en: "We work with several partner banks and can handle your loan application from paperwork to approval.",
        zh: "我们与多家银行合作，可协助您从准备文件到贷款审批的全过程。",
      },
      {
        th: "โดยทั่วไปธนาคารจะดูให้ยอดผ่อนทุกก้อนรวมกันไม่เกินราว 40–50% ของรายได้ต่อเดือน\nตัวอย่างคร่าวๆ กู้ 1 ล้านบาท ผ่อน 30 ปี ตกประมาณเดือนละ 5,500–6,500 บาท ขึ้นกับอัตราดอกเบี้ย",
        en: "Banks usually want all your monthly repayments together to stay under about 40–50% of your monthly income.\nRough example: a 1,000,000 THB loan over 30 years is about 5,500–6,500 THB a month, depending on the interest rate.",
        zh: "银行一般要求所有月供合计不超过月收入的约 40–50%。\n粗略举例：贷款 100 万泰铢、30 年期，每月约 5,500–6,500 泰铢，视利率而定。",
      },
    ],
    options: [
      { label: { th: "เอกสารขอสินเชื่อ", en: "Loan documents", zh: "贷款所需文件" }, next: "docs" },
      { label: { th: "ดูบริการสินเชื่อ", en: "Our loan service", zh: "查看贷款服务" }, href: "/loan" },
      TALK_TO_STAFF,
      BACK_TO_MENU,
    ],
  },

  docs: {
    id: "docs",
    keywords: ["เอกสาร", "สลิป", "สเตทเมนท์", "statement", "document", "paper", "文件", "材料"],
    messages: [
      {
        th: "เอกสารที่ผู้ซื้อควรเตรียม\n• บัตรประชาชน และทะเบียนบ้าน\n• ทะเบียนสมรส/หย่า, ใบเปลี่ยนชื่อ (ถ้ามี)\n\nถ้าขอสินเชื่อ เพิ่ม:\n• พนักงานประจำ: สลิปเงินเดือน + หนังสือรับรองเงินเดือน + Statement ย้อนหลัง 6 เดือน\n• เจ้าของกิจการ: เอกสารจดทะเบียนกิจการ + Statement ย้อนหลัง 6–12 เดือน",
        en: "Documents the buyer should prepare:\n• ID card (or passport) and house registration\n• Marriage/divorce certificate, name-change certificate (if any)\n\nFor a loan, also:\n• Employees: payslip, salary certificate and 6 months of bank statements\n• Business owners: business registration and 6–12 months of bank statements",
        zh: "买方需准备的文件：\n• 身份证（或护照）及户籍本\n• 结婚/离婚证、改名证明（如有）\n\n如需贷款，还需：\n• 受雇人员：工资单、收入证明及近 6 个月银行流水\n• 企业主：营业登记文件及近 6–12 个月银行流水",
      },
    ],
    options: [
      { label: { th: "สินเชื่อบ้าน", en: "Home loans", zh: "房屋贷款" }, next: "loan" },
      { label: { th: "ขั้นตอนการซื้อบ้าน", en: "How to buy a home", zh: "购房流程" }, next: "steps" },
      BACK_TO_MENU,
    ],
  },

  inspect: {
    id: "inspect",
    keywords: ["ตรวจ", "เช็ค", "ดูบ้าน", "โฉนด", "รอยร้าว", "น้ำท่วม", "check", "inspect", "title deed", "检查", "看房", "地契"],
    messages: [
      {
        th: "ก่อนตัดสินใจซื้อ แนะนำให้ตรวจสิ่งเหล่านี้ครับ\n• โฉนด: ชื่อเจ้าของตรงกับผู้ขาย และไม่มีภาระจำนอง/อายัดค้างอยู่\n• ทำเล: การเดินทาง ที่ทำงาน โรงเรียน และประวัติน้ำท่วม\n• โครงสร้าง: รอยร้าว หลังคารั่ว ความชื้น\n• ระบบน้ำ-ไฟ และสภาพสุขภัณฑ์\n• ค่าส่วนกลาง และค่าใช้จ่ายที่ค้างชำระ",
        en: "Before you decide, check these:\n• Title deed: the owner's name matches the seller, with no mortgage or seizure still on it\n• Location: commute, work, schools and flood history\n• Structure: cracks, roof leaks, damp\n• Water and electrical systems, bathroom fixtures\n• Common fees and any unpaid bills",
        zh: "决定购买前，建议检查以下几点：\n• 地契：业主姓名与卖方一致，且无未解除的抵押或查封\n• 位置：交通、工作地点、学校及历史水淹情况\n• 结构：裂缝、屋顶漏水、潮湿\n• 水电系统及卫浴设施\n• 物业费及是否有欠费",
      },
      {
        th: "ทีมเราช่วยตรวจเอกสารสิทธิ์และพาเข้าชมทรัพย์ให้ได้ครับ",
        en: "Our team can check the title documents and take you to view the property.",
        zh: "我们的团队可以帮您核查产权文件并陪同看房。",
      },
    ],
    options: [
      { label: { th: "🔎 หาทรัพย์ตามงบ (ซื้อ/เช่า)", en: "🔎 Find a property by budget", zh: "🔎 按预算找房（买/租）" }, next: "search_deal" },
      TALK_TO_STAFF,
      BACK_TO_MENU,
    ],
  },

  foreigner: {
    id: "foreigner",
    keywords: ["ต่างชาติ", "ต่างด้าว", "foreign", "foreigner", "expat", "外国", "外籍"],
    messages: [
      {
        th: "ชาวต่างชาติซื้อคอนโดในชื่อตัวเองได้ ภายในโควตาต่างชาติไม่เกิน 49% ของพื้นที่ห้องชุดในอาคาร และต้องโอนเงินซื้อจากต่างประเทศเข้ามา\nส่วนบ้านและที่ดิน โดยทั่วไปชาวต่างชาติถือกรรมสิทธิ์ที่ดินไม่ได้ จึงมักใช้วิธีเช่าระยะยาว",
        en: "Foreigners can own a condo in their own name, within the foreign quota of 49% of the building's unit area, with the purchase money sent in from abroad.\nForeigners generally cannot own land, so houses are usually taken on a long-term lease instead.",
        zh: "外国人可以以本人名义购买公寓，但须在该楼外国人配额（套房总面积的 49%）之内，且购房款须从国外汇入泰国。\n外国人一般不能拥有土地，因此别墅/住宅通常采用长期租赁的方式。",
      },
      {
        th: "รายละเอียดขึ้นกับแต่ละกรณี คุยกับทีมงานเพื่อเช็คให้ได้ครับ",
        en: "Details vary case by case. Talk to our team and we'll check yours.",
        zh: "具体情况因人而异，欢迎联系我们的团队为您核实。",
      },
    ],
    options: [TALK_TO_STAFF, BACK_TO_MENU],
  },

  // ---------- Availability & price by property code ----------
  ask_code: {
    id: "ask_code",
    askCode: true,
    weight: 0.5,
    keywords: [
      "ว่าง", "ยังอยู่", "มีคนเช่า", "มีคนซื้อ", "เช่าไปแล้ว", "ขายไปแล้ว", "ขายแล้ว", "ราคา", "เท่าไร", "เท่าไหร่", "กี่บาท", "รหัส",
      "available", "still", "sold", "rented", "price", "how much", "code",
      "还在", "已售", "已租", "价格", "多少钱", "编号",
    ],
    messages: [
      {
        th: "พิมพ์รหัสทรัพย์ 5 หลักมาได้เลยครับ (เช่น 26046) ผมจะเช็คให้ว่ายังว่างไหม และราคาเท่าไร\nรหัสทรัพย์อยู่บนหน้าประกาศและรูปปกครับ",
        en: "Type the 5-digit property code (e.g. 26046) and I'll check whether it's still available and its price.\nYou'll find the code on the listing page and cover photo.",
        zh: "请输入 5 位房源编号（例如 26046），我来帮您查询是否还在以及价格。\n编号可在房源页面和封面图上找到。",
      },
    ],
    options: [TALK_TO_STAFF, BACK_TO_MENU],
  },

  // ---------- Property search flow: buy/rent -> type -> budget -> results ----------
  // (from a listing page, "similar" skips these: it uses that listing's deal, type and area)
  search_deal: {
    id: "search_deal",
    keywords: ["หาบ้าน", "หาทรัพย์", "ค้นหา", "บ้านขาย", "บ้านเช่า", "คอนโด", "ทาวน์", "search", "find", "for sale", "for rent", "搜索", "找房", "出售", "出租"],
    messages: [
      {
        th: "มาหาทรัพย์กันครับ 🏡 สนใจซื้อหรือเช่าครับ?",
        en: "Let's find you a place 🏡 Buying or renting?",
        zh: "我们来找房吧 🏡 您想买还是租？",
      },
    ],
    options: [
      { label: { th: "ซื้อ", en: "Buy", zh: "购买" }, next: "search_type", search: { deal: "sell" } },
      { label: { th: "เช่า", en: "Rent", zh: "租赁" }, next: "search_type", search: { deal: "rent" } },
      BACK_TO_MENU,
    ],
  },

  search_type: {
    id: "search_type",
    messages: [
      {
        th: "สนใจทรัพย์ประเภทไหนครับ?",
        en: "What type of property?",
        zh: "您对哪种类型感兴趣？",
      },
    ],
    options: [
      { label: { th: "บ้านเดี่ยว", en: "Detached house", zh: "独栋别墅" }, next: "search_budget", search: { propertyType: "DETACHED_HOUSE" } },
      { label: { th: "ทาวน์เฮาส์", en: "Townhouse", zh: "联排别墅" }, next: "search_budget", search: { propertyType: "TOWNHOUSE" } },
      { label: { th: "คอนโด", en: "Condo", zh: "公寓" }, next: "search_budget", search: { propertyType: "CONDO" } },
      { label: { th: "อาคารพาณิชย์", en: "Commercial building", zh: "商业楼" }, next: "search_budget", search: { propertyType: "COMMERCIAL" } },
      { label: { th: "ทุกประเภท", en: "Any type", zh: "所有类型" }, next: "search_budget", search: { propertyType: undefined } },
      BACK_TO_MENU,
    ],
  },

  /** budget for buying (the widget swaps in search_budget_rent when renting) */
  search_budget: {
    id: "search_budget",
    messages: [
      {
        th: "งบที่สะดวกประมาณเท่าไรครับ?",
        en: "What budget works for you?",
        zh: "您方便的预算大约是多少？",
      },
    ],
    options: [
      { label: { th: "ไม่เกิน 3 ล้าน", en: "Up to 3M THB", zh: "300 万以内" }, next: "search_results", search: { minPrice: undefined, maxPrice: 3_000_000 } },
      { label: { th: "3–5 ล้าน", en: "3–5M THB", zh: "300–500 万" }, next: "search_results", search: { minPrice: 3_000_000, maxPrice: 5_000_000 } },
      { label: { th: "5–10 ล้าน", en: "5–10M THB", zh: "500–1000 万" }, next: "search_results", search: { minPrice: 5_000_000, maxPrice: 10_000_000 } },
      { label: { th: "มากกว่า 10 ล้าน", en: "Over 10M THB", zh: "1000 万以上" }, next: "search_results", search: { minPrice: 10_000_000, maxPrice: undefined } },
      { label: { th: "ไม่จำกัดงบ", en: "No limit", zh: "不限预算" }, next: "search_results", search: { minPrice: undefined, maxPrice: undefined } },
    ],
  },

  search_budget_rent: {
    id: "search_budget_rent",
    messages: [
      {
        th: "ค่าเช่าต่อเดือนที่สะดวกประมาณเท่าไรครับ?",
        en: "What monthly rent works for you?",
        zh: "您方便的月租大约是多少？",
      },
    ],
    options: [
      { label: { th: "ไม่เกิน 10,000", en: "Up to 10,000", zh: "1 万以内" }, next: "search_results", search: { minPrice: undefined, maxPrice: 10_000 } },
      { label: { th: "10,000–20,000", en: "10,000–20,000", zh: "1–2 万" }, next: "search_results", search: { minPrice: 10_000, maxPrice: 20_000 } },
      { label: { th: "20,000–50,000", en: "20,000–50,000", zh: "2–5 万" }, next: "search_results", search: { minPrice: 20_000, maxPrice: 50_000 } },
      { label: { th: "มากกว่า 50,000", en: "Over 50,000", zh: "5 万以上" }, next: "search_results", search: { minPrice: 50_000, maxPrice: undefined } },
      { label: { th: "ไม่จำกัดงบ", en: "No limit", zh: "不限预算" }, next: "search_results", search: { minPrice: undefined, maxPrice: undefined } },
    ],
  },

  search_results: {
    id: "search_results",
    runSearch: true,
    messages: [],
    options: [
      { label: { th: "ค้นหาใหม่", en: "Search again", zh: "重新搜索" }, next: "search_deal" },
      TALK_TO_STAFF,
      BACK_TO_MENU,
    ],
  },

  // ---------- Contact & fallback ----------
  contact: {
    id: "contact",
    keywords: ["ติดต่อ", "เจ้าหน้าที่", "โทร", "ไลน์", "line", "contact", "call", "phone", "agent", "联系", "电话", "客服"],
    messages: [
      {
        th: `ติดต่อทีมงานได้เลยครับ\n📞 โทร ${CONTACT.phone}\n💬 LINE ${CONTACT.line}`,
        en: `You can reach our team here:\n📞 Call ${CONTACT.phone}\n💬 LINE ${CONTACT.line}`,
        zh: `欢迎联系我们的团队：\n📞 电话 ${CONTACT.phone}\n💬 LINE ${CONTACT.line}`,
      },
    ],
    options: [
      { label: { th: "📞 โทรเลย", en: "📞 Call now", zh: "📞 立即致电" }, href: CONTACT.phoneHref },
      { label: { th: "💬 แชท LINE", en: "💬 Chat on LINE", zh: "💬 LINE 聊天" }, href: CONTACT.lineHref },
      { label: { th: "ฝากข้อความ", en: "Leave a message", zh: "留言" }, href: "/contact" },
      BACK_TO_MENU,
    ],
  },

  fallback: {
    id: "fallback",
    messages: [
      {
        th: "ขอโทษครับ ผมยังตอบคำถามนี้ไม่ได้ 🙏 ลองเลือกหัวข้อด้านล่าง หรือคุยกับเจ้าหน้าที่ได้เลยครับ",
        en: "Sorry, I can't answer that yet 🙏 Pick a topic below, or talk to our team.",
        zh: "抱歉，我暂时无法回答这个问题 🙏 请选择下面的主题，或联系工作人员。",
      },
    ],
    options: MENU_OPTIONS,
  },
};

/** Property codes are 5 digits; a code anywhere in a typed message triggers a lookup. */
export function findCode(text: string): string | null {
  return text.match(/(?<!\d)\d{5}(?!\d)/)?.[0] ?? null;
}

/** Replies for a code lookup ({code}, {title}, {price} are filled in). */
export const STATUS_TEXT = {
  available: {
    th: "รหัส {code}\n{title}\n✅ ยังว่างอยู่ครับ",
    en: "Code {code}\n{title}\n✅ Still available",
    zh: "编号 {code}\n{title}\n✅ 目前仍可租/售",
  },
  sellPrice: { th: "💰 ราคาขาย {price} บาท", en: "💰 Sale price: {price} THB", zh: "💰 售价：{price} 泰铢" },
  rentPrice: { th: "💰 ค่าเช่า {price} บาท/เดือน", en: "💰 Rent: {price} THB/month", zh: "💰 租金：{price} 泰铢/月" },
  noPrice: { th: "💰 ราคา: สอบถามทีมงาน", en: "💰 Price: please ask our team", zh: "💰 价格：请咨询我们的团队" },
  availableNote: {
    th: "สถานะนี้อ้างอิงจากระบบ ก่อนนัดดู ทีมงานจะเช็คกับเจ้าของอีกครั้งครับ",
    en: "This status comes from our system. Our team will confirm with the owner before your viewing.",
    zh: "此状态来自系统记录，预约看房前我们的团队会再次向业主确认。",
  },
  rented: {
    th: "รหัส {code}\n{title}\n❌ มีผู้เช่าแล้วครับ",
    en: "Code {code}\n{title}\n❌ Already rented",
    zh: "编号 {code}\n{title}\n❌ 已出租",
  },
  sold: {
    th: "รหัส {code}\n{title}\n❌ ขายไปแล้วครับ",
    en: "Code {code}\n{title}\n❌ Already sold",
    zh: "编号 {code}\n{title}\n❌ 已售出",
  },
  unavailable: {
    th: "รหัส {code}\n{title}\n❌ ทรัพย์นี้มีผู้เช่าหรือผู้ซื้อแล้วครับ",
    en: "Code {code}\n{title}\n❌ This property has already been rented or sold",
    zh: "编号 {code}\n{title}\n❌ 该房源已出租或已售出",
  },
  unavailableNote: {
    th: "ให้ผมช่วยหาทรัพย์ใกล้เคียงไหมครับ หรือคุยกับทีมงานได้เลย",
    en: "Shall I help you find something similar? Or talk to our team.",
    zh: "需要我帮您找类似的房源吗？也可以联系我们的团队。",
  },
  notFound: {
    th: "ไม่พบรหัสทรัพย์ {code} ครับ 🙏 ลองเช็ครหัสอีกครั้ง หรือส่งลิงก์/รูปประกาศให้ทีมงานทาง LINE ได้เลยครับ",
    en: "I couldn't find property code {code} 🙏 Please check the code, or send the listing link/photo to our team on LINE.",
    zh: "未找到房源编号 {code} 🙏 请核对编号，或通过 LINE 把房源链接/图片发给我们的团队。",
  },
  viewListing: { th: "ดูรายละเอียดทรัพย์", en: "View listing", zh: "查看房源详情" },
  bookViewing: { th: "นัดดูทรัพย์", en: "Book a viewing", zh: "预约看房" },
  otherCode: { th: "เช็ครหัสอื่น", en: "Check another code", zh: "查询其他编号" },
  findSimilar: { th: "🔎 หาทรัพย์อื่น", en: "🔎 Find other properties", zh: "🔎 找其他房源" },
  /** shown when the customer is on (or moves to) a listing page */
  viewing: {
    th: "เห็นว่ากำลังดูทรัพย์รหัส {code} อยู่ ถามเรื่องทรัพย์นี้ได้เลยครับ 😊",
    en: "I see you're looking at property {code}. Ask me anything about it 😊",
    zh: "您正在浏览房源 {code}，有关这个房源的问题都可以问我 😊",
  },
  viewingBadge: { th: "กำลังดู: รหัส {code}", en: "Viewing: {code}", zh: "正在浏览：{code}" },
  /** added to the contact reply so staff know which property */
  handoff: {
    th: "แจ้งทีมงานว่าสนใจรหัส {code} ได้เลยครับ ถ้ากดแชท LINE ผมใส่รหัสไว้ในข้อความให้แล้ว",
    en: "Mention code {code} to our team. If you tap LINE, I've already put the code in the message.",
    zh: "请告诉工作人员您感兴趣的编号 {code}。点击 LINE 时，我已把编号填入消息中。",
  },
  /** pre-filled message sent to LINE / the contact form */
  handoffMessage: {
    th: "สวัสดีครับ/ค่ะ สนใจทรัพย์รหัส {code}\n{url}",
    en: "Hello, I'm interested in property {code}\n{url}",
    zh: "您好，我对房源 {code} 感兴趣\n{url}",
  },
} satisfies Record<string, L>;

export function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

/**
 * Main questions shown first, depending on the page the customer is on.
 * Used wherever a node offers MENU_OPTIONS (welcome, main menu, fallback).
 * `section` is the path part after /{lang}/, e.g. "property", "loan", "buy".
 */
export const PAGE_QUESTIONS = {
  isAvailable: { th: "ทรัพย์นี้ยังว่างไหม?", en: "Is this property still available?", zh: "这个房源还在吗？" },
  price: { th: "ราคาเท่าไร?", en: "How much is it?", zh: "价格多少？" },
  bookViewing: { th: "นัดดูทรัพย์นี้", en: "Book a viewing", zh: "预约看这个房源" },
  monthly: { th: "ผ่อนเดือนละเท่าไร / สินเชื่อ", en: "Monthly payment / loans", zh: "月供多少 / 贷款" },
  specs: { th: "ห้องนอน / ห้องน้ำ / พื้นที่ / ที่จอดรถ", en: "Bedrooms / bathrooms / size / parking", zh: "卧室 / 卫生间 / 面积 / 车位" },
  location: { th: "พิกัด / ทำเล", en: "Location / neighbourhood", zh: "位置 / 周边" },
  similar: { th: "ทรัพย์อื่นในทำเลนี้ตามงบ", en: "Others in this area, within budget", zh: "同区域其他房源（按预算）" },
  more: { th: "คำถามอื่นๆ", en: "Other questions", zh: "其他问题" },
  teaser: {
    th: "ทรัพย์ {code} ยังว่างไหม? ราคาเท่าไร? ถามได้เลย 💬",
    en: "Is {code} still available? How much? Ask me 💬",
    zh: "{code} 还在吗？价格多少？问我吧 💬",
  },
} satisfies Record<string, L>;

export function primaryOptions(section: string | undefined, pageCode: string | null): ChatOption[] {
  if (pageCode) {
    return [
      { label: PAGE_QUESTIONS.isAvailable, lookupCode: pageCode },
      { label: PAGE_QUESTIONS.price, lookupCode: pageCode },
      { label: PAGE_QUESTIONS.specs, lookupCode: pageCode, ask: ["specs"] },
      { label: PAGE_QUESTIONS.location, lookupCode: pageCode, ask: ["location"] },
      { label: PAGE_QUESTIONS.similar, lookupCode: pageCode, ask: ["similar"] },
      { label: PAGE_QUESTIONS.bookViewing, next: "contact" },
      { label: PAGE_QUESTIONS.monthly, next: "loan" },
      { label: PAGE_QUESTIONS.more, next: "menu_all" },
    ];
  }
  const firstOn: Record<string, string[]> = {
    loan: ["loan", "docs", "costs"],
    buy: ["search_deal", "ask_code", "steps"],
    rent: ["search_deal", "ask_code"],
  };
  const first = firstOn[section ?? ""];
  if (!first) return MENU_OPTIONS;
  return [...MENU_OPTIONS].sort((a, b) => {
    const ia = first.indexOf(a.next ?? ""), ib = first.indexOf(b.next ?? "");
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}

/**
 * Typed words that ask about one property. "status" is not here: it is decided by
 * matchNode (ask_code), whose low weight keeps "ค่าโอนเท่าไหร่" on the costs answer.
 */
export const ASK_KEYWORDS: Record<Exclude<AskKey, "status">, string[]> = {
  bedrooms: ["ห้องนอน", "นอนกี่", "bedroom", "卧室"],
  bathrooms: ["ห้องน้ำ", "bathroom", "toilet", "卫生间", "浴室", "厕所"],
  size: ["พื้นที่ใช้สอย", "ขนาด", "กี่ตร", "ตร.ม", "ตารางเมตร", "ตร.วา", "ตารางวา", "เนื้อที่", "กี่ไร่", "sqm", "size", "面积", "多大"],
  parking: ["จอดรถ", "ที่จอด", "กี่คัน", "parking", "停车", "车位"],
  floors: ["กี่ชั้น", "ชั้นที่", "floors", "storey", "几层", "楼层"],
  specs: ["สเปค", "สเป็ค", "รายละเอียด", "ข้อมูลทรัพย์", "details", "spec", "详情", "详细"],
  location: ["พิกัด", "ทำเล", "ที่ตั้ง", "อยู่ที่ไหน", "อยู่ไหน", "แถวไหน", "ตรงไหน", "แผนที่", "โลเคชั่น", "ใกล้อะไร", "location", "where", "map", "address", "nearby", "位置", "地址", "在哪", "地图", "附近"],
  similar: ["ทรัพย์อื่น", "หลังอื่น", "ห้องอื่น", "ใกล้เคียง", "แนะนำทรัพย์", "ตัวเลือกอื่น", "other propert", "similar", "recommend", "其他房源", "推荐", "类似"],
};

export function detectAsks(text: string): AskKey[] {
  const q = text.toLowerCase();
  const found = (Object.keys(ASK_KEYWORDS) as (keyof typeof ASK_KEYWORDS)[]).filter((k) =>
    ASK_KEYWORDS[k].some((kw) => q.includes(kw.toLowerCase()))
  );
  // "other properties in this area" mentions the area too: that's a similar-search, not a location question
  return found.includes("similar") ? ["similar"] : found;
}

/** Lines for property facts ({n} = value). */
export const DETAIL_TEXT = {
  header: { th: "รหัส {code}\n{title}", en: "Code {code}\n{title}", zh: "编号 {code}\n{title}" },
  bedrooms: { th: "🛏 ห้องนอน {n} ห้อง", en: "🛏 {n} bedroom(s)", zh: "🛏 卧室 {n} 间" },
  bathrooms: { th: "🛁 ห้องน้ำ {n} ห้อง", en: "🛁 {n} bathroom(s)", zh: "🛁 卫生间 {n} 间" },
  maidRooms: { th: "🧹 ห้องแม่บ้าน {n} ห้อง", en: "🧹 {n} maid's room(s)", zh: "🧹 佣人房 {n} 间" },
  floors: { th: "🏠 {n} ชั้น", en: "🏠 {n} floor(s)", zh: "🏠 {n} 层" },
  unitFloor: { th: "🏢 ห้องอยู่ชั้น {n}", en: "🏢 Unit on floor {n}", zh: "🏢 位于 {n} 楼" },
  usableArea: { th: "📐 พื้นที่ใช้สอย {n} ตร.ม.", en: "📐 Usable area {n} sq.m.", zh: "📐 使用面积 {n} 平方米" },
  landSize: { th: "🌳 ขนาดที่ดิน {n}", en: "🌳 Land {n}", zh: "🌳 土地面积 {n}" },
  parking: { th: "🚗 จอดรถได้ {n} คัน", en: "🚗 Parking for {n} car(s)", zh: "🚗 可停 {n} 辆车" },
  // shown when the listing doesn't have that fact filled in
  missingBedrooms: { th: "🛏 ห้องนอน: ไม่ได้ระบุไว้", en: "🛏 Bedrooms: not specified", zh: "🛏 卧室：未注明" },
  missingBathrooms: { th: "🛁 ห้องน้ำ: ไม่ได้ระบุไว้", en: "🛁 Bathrooms: not specified", zh: "🛁 卫生间：未注明" },
  missingSize: { th: "📐 ขนาดพื้นที่: ไม่ได้ระบุไว้", en: "📐 Size: not specified", zh: "📐 面积：未注明" },
  missingParking: { th: "🚗 ที่จอดรถ: ไม่ได้ระบุไว้", en: "🚗 Parking: not specified", zh: "🚗 车位：未注明" },
  missingFloors: { th: "🏠 จำนวนชั้น: ไม่ได้ระบุไว้", en: "🏠 Floors: not specified", zh: "🏠 层数：未注明" },
  missingNote: {
    th: "ข้อที่ไม่ได้ระบุ สอบถามทีมงานได้เลยครับ",
    en: "For anything not specified, please ask our team.",
    zh: "未注明的信息请咨询我们的团队。",
  },
  location: { th: "📍 ทำเล: {n}", en: "📍 Location: {n}", zh: "📍 位置：{n}" },
  project: { th: "🏘 โครงการ: {n}", en: "🏘 Project: {n}", zh: "🏘 项目：{n}" },
  noLocation: { th: "📍 ทำเล: ไม่ได้ระบุไว้", en: "📍 Location: not specified", zh: "📍 位置：未注明" },
  nearbyTitle: { th: "สถานที่ใกล้เคียง:", en: "Nearby:", zh: "附近地点：" },
  openMap: { th: "📍 เปิดแผนที่ Google Maps", en: "📍 Open in Google Maps", zh: "📍 在 Google 地图中打开" },
} satisfies Record<string, L>;

/** Replies for "other properties in this area within budget". */
export const SIMILAR_TEXT = {
  intro: {
    th: "จะหา{type}{deal}ใน{area}ให้ครับ",
    en: "I'll look for {type} {deal} in {area}.",
    zh: "我来帮您找{area}{deal}的{type}。",
  },
  dealSell: { th: "ขาย", en: "for sale", zh: "出售" },
  dealRent: { th: "ให้เช่า", en: "for rent", zh: "出租" },
  anyType: { th: "ทรัพย์", en: "properties", zh: "房源" },
  nearPrice: { th: "ใกล้เคียงราคาทรัพย์นี้ (±20%)", en: "Close to this price (±20%)", zh: "与此房源价格接近（±20%）" },
  foundDistrict: { th: "เจอ {n} รายการในย่าน{area}ครับ", en: "Found {n} in {area}.", zh: "在{area}找到 {n} 个房源。" },
  foundProvince: {
    th: "ใน{district}ยังไม่มีที่ตรงงบ แต่เจอใน{province} {n} รายการครับ",
    en: "Nothing in {district} matches yet, but I found {n} in {province}.",
    zh: "{district}暂无符合预算的房源，但在{province}找到 {n} 个。",
  },
  perMonth: { th: "บาท/เดือน", en: "THB/month", zh: "泰铢/月" },
} satisfies Record<string, L>;

/** Names of property types, for "จะหาบ้านเดี่ยวใน..." */
export const TYPE_NAMES: Record<string, L> = {
  DETACHED_HOUSE: { th: "บ้านเดี่ยว", en: "detached houses", zh: "独栋别墅" },
  TOWNHOUSE: { th: "ทาวน์เฮาส์", en: "townhouses", zh: "联排别墅" },
  SEMI_DETACHED: { th: "บ้านแฝด", en: "semi-detached houses", zh: "双拼别墅" },
  VILLA: { th: "วิลล่า", en: "villas", zh: "别墅" },
  FACTORY: { th: "โรงงาน", en: "factories", zh: "工厂" },
  WAREHOUSE: { th: "โกดัง", en: "warehouses", zh: "仓库" },
  OFFICE: { th: "ออฟฟิศ", en: "offices", zh: "办公室" },
  RETAIL: { th: "ร้านค้า", en: "shops", zh: "商铺" },
  LAND: { th: "ที่ดิน", en: "land", zh: "土地" },
  COMMERCIAL: { th: "อาคารพาณิชย์", en: "commercial buildings", zh: "商业楼" },
  APARTMENT: { th: "อพาร์ทเม้นท์", en: "apartments", zh: "公寓楼" },
  CONDO: { th: "คอนโด", en: "condos", zh: "公寓" },
};

/** Words that just mean hello: answer with the menu. */
const GREETINGS = ["สวัสดี", "หวัดดี", "hello", "hi", "hey", "你好", "您好"];

/** Find the node that best matches a typed question. */
export function matchNode(text: string): ChatNode {
  const q = text.toLowerCase().trim();
  if (!q) return NODES.fallback;

  let best: ChatNode | null = null;
  let bestScore = 0;
  for (const node of Object.values(NODES)) {
    if (!node.keywords) continue;
    let score = 0;
    for (const kw of node.keywords) {
      if (q.includes(kw.toLowerCase())) score += kw.length; // longer match = more specific
    }
    score *= node.weight ?? 1;
    if (score > bestScore) {
      best = node;
      bestScore = score;
    }
  }
  if (best) return best;
  if (GREETINGS.some((g) => q.includes(g))) return NODES.menu;
  return NODES.fallback;
}
