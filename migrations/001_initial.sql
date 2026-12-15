CREATE TABLE IF NOT EXISTS folders (
  id uuid PRIMARY KEY,
  name varchar(120) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS maps (
  id uuid PRIMARY KEY,
  title varchar(160) NOT NULL,
  folder_id uuid REFERENCES folders(id) ON DELETE SET NULL,
  document jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS maps_folder_idx ON maps(folder_id);
CREATE INDEX IF NOT EXISTS maps_updated_idx ON maps(updated_at DESC);
