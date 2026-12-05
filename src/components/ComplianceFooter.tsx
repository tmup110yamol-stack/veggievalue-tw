"use client";

import { TEST_IDS } from "@/types/schema";

export function ComplianceFooter() {
  return (
    <footer
      data-testid={TEST_IDS.COMPLIANCE_FOOTER}
      data-compliance-disclaimer="true"
      className="mt-6 rounded-2xl border border-slate-200 bg-slate-100 p-4 text-[11px] leading-relaxed text-slate-600"
    >
      <h2 className="text-xs font-bold text-slate-800">
        資料來源、合規聲明與健康提醒
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-4">
        <li>
          <strong>未烹調生鮮可食基準：</strong>
          本平台營養素與每份（100g）數值均以未烹調生鮮可食部位為基準；實際烹調後重量與營養留存隨料理方式而異。
        </li>
        <li>
          <strong>烹調提示：</strong>
          蔬菜經「汆燙可降低草酸與鉀含量」，如有特殊飲食需求請依營養師或醫師指示調整。
        </li>
        <li>
          <strong>腎臟病患限鉀提醒：</strong>
          本平台提供高鉀蔬菜參考資訊僅供一般均衡飲食對照，慢性腎臟病患或須限制鉀離子攝取者，請務必遵從醫療人員建議，勿自行大量攝取高鉀食材。
        </li>
        <li>
          <strong>批發價基準／推估零售區間誤差警語：</strong>
          台灣自民國 96 年起已無全國官方統一零售菜價基準，本平台以農業部批發市場交易均價為唯一事實基準；零售參考區間係依品類倍數推估，傳統市場、超市與量販店實際售價仍有落差。
        </li>
        <li>
          <strong>資料核對狀態標註：</strong>
          60 種核心蔬菜營養成分與廢棄率已對齊衛福部食藥署 TFND（InfoId=20 修正熱量口徑）與農業部作物代號（VERIFIED_TFND_INFOID20）。
        </li>
      </ul>
    </footer>
  );
}
