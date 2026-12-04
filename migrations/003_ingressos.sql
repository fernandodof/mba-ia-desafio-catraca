CREATE TABLE tickets (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  -- Nulo na compra de parceiro, que não se liga a conta.
  buyer_id text REFERENCES users (id),
  buyer_email text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('storefront', 'partner')),
  code text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  price_paid_cents int NOT NULL CHECK (price_paid_cents > 0),
  -- Quando o gateway responde e o quê: o número do cartão não é guardado (ADR 0003).
  gateway_due_at timestamptz NOT NULL,
  gateway_approves boolean NOT NULL,
  checked_in_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_event_id_idx ON tickets (event_id);
CREATE INDEX tickets_buyer_id_idx ON tickets (buyer_id);
CREATE INDEX tickets_pending_idx ON tickets (gateway_due_at) WHERE status = 'pending';
