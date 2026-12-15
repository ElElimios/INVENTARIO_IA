export type StockStatus = "available" | "low" | "out";

export interface StorageLocation {
  id: string;
  name: string;
  description: string;
  created_by: string;
  created_at: string;
}

export interface ComponentTag {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
}

export interface ComponentItem {
  id: string;
  name: string;
  tag: string;
  quantity: number;
  low_stock_threshold: number;
  details: string;
  location: string;
  created_at: string;
  updated_at: string;
}

export type LoanStatus = "active" | "returned";

export interface LoanRecord {
  id: string;
  loan_group_id?: string | null;
  component_id: string | null;
  component_name: string;
  component_location: string;
  quantity: number;
  student_name: string;
  student_group: string;
  classroom: string;
  departure_time: string;
  expected_return_time: string | null;
  returned_at: string | null;
  status: LoanStatus;
  notes: string;
  created_at: string;
}

export type MovementType =
  | "create"
  | "update"
  | "adjust"
  | "loan_out"
  | "loan_return"
  | "delete";

export interface InventoryMovement {
  id: string;
  component_id: string | null;
  component_name: string;
  movement_type: MovementType;
  quantity_delta: number;
  quantity_after: number | null;
  description: string;
  actor_name: string;
  created_at: string;
}

export interface ComponentPayload {
  name: string;
  tag: string;
  quantity: number;
  low_stock_threshold: number;
  details: string;
  location: string;
  reason?: string;
}

export interface LoanItemInput {
  component_id: string;
  quantity: number;
}

export interface LoanPayload {
  component_id: string;
  quantity: number;
  student_name: string;
  student_group: string;
  classroom: string;
  departure_time: string;
  expected_return_time: string | null;
  notes: string;
}

export interface MultiLoanPayload {
  items: LoanItemInput[];
  student_name: string;
  student_group: string;
  classroom: string;
  departure_time: string;
  expected_return_time: string | null;
  notes: string;
}

export type ConnectionState = "connecting" | "realtime" | "demo" | "error";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
}
