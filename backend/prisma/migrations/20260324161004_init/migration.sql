-- CreateTable
CREATE TABLE "OrderSnapshot" (
    "id" TEXT NOT NULL,
    "callback" TEXT NOT NULL,
    "orderId" BIGINT NOT NULL,
    "pair" TEXT NOT NULL,
    "sellToken0" BOOLEAN NOT NULL,
    "coefficient" TEXT NOT NULL,
    "threshold" TEXT NOT NULL,
    "orderType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" TEXT NOT NULL,
    "chainId" INTEGER NOT NULL,
    "contract" TEXT NOT NULL,
    "eventName" TEXT NOT NULL,
    "txHash" TEXT NOT NULL,
    "logIndex" INTEGER NOT NULL,
    "blockNumber" BIGINT NOT NULL,
    "blockTimestamp" BIGINT NOT NULL,
    "orderId" BIGINT,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrderSnapshot_callback_orderId_idx" ON "OrderSnapshot"("callback", "orderId");

-- CreateIndex
CREATE INDEX "OrderSnapshot_status_idx" ON "OrderSnapshot"("status");

-- CreateIndex
CREATE INDEX "OrderEvent_orderId_idx" ON "OrderEvent"("orderId");

-- CreateIndex
CREATE INDEX "OrderEvent_eventName_idx" ON "OrderEvent"("eventName");

-- CreateIndex
CREATE INDEX "OrderEvent_blockNumber_logIndex_idx" ON "OrderEvent"("blockNumber", "logIndex");
