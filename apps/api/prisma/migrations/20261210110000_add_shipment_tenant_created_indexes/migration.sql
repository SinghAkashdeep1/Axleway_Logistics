-- CreateIndex
CREATE INDEX "shipments_tenant_id_created_at_idx" ON "shipments"("tenant_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "shipments_tenant_id_customer_id_created_at_idx" ON "shipments"("tenant_id", "customer_id", "created_at" DESC);

