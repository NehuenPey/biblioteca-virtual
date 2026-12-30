CREATE INDEX "Loan_fechaSolicitud_idx" ON "Loan"("fechaSolicitud");
CREATE INDEX "Loan_estado_fechaSolicitud_idx" ON "Loan"("estado", "fechaSolicitud");
