export type PartnerStoreId =
  | "shein"
  | "temu"
  | "fashionnova"
  | "rnb"
  | "victoriassecret"
  | "amazon"
  | "trendyol"
  | "ikea"

export interface PartnerStore {
  id: PartnerStoreId
  name: string
}

export const PARTNER_STORES: PartnerStore[] = [
  { id: "shein", name: "SHEIN" },
  { id: "temu", name: "TEMU" },
  { id: "fashionnova", name: "Fashion Nova" },
  { id: "rnb", name: "R&B" },
  { id: "victoriassecret", name: "Victoria’s Secret" },
  { id: "amazon", name: "Amazon" },
  { id: "trendyol", name: "Trendyol" },
  { id: "ikea", name: "IKEA" },
]
