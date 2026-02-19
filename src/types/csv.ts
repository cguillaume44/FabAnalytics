export type CSVRow = Record<string, string>;

export interface Dataset {
  id?: number;
  name: string;
  createdAt: Date;
}

export interface Row {
  id?: number;
  datasetId: number;
  data: CSVRow;
}
