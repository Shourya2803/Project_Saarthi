-- CreateTable
CREATE TABLE "instruments" (
    "id" SERIAL NOT NULL,
    "symbol" VARCHAR(32) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "sector" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instruments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_history" (
    "id" SERIAL NOT NULL,
    "instrument_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "open" DECIMAL(14,4) NOT NULL,
    "high" DECIMAL(14,4) NOT NULL,
    "low" DECIMAL(14,4) NOT NULL,
    "close" DECIMAL(14,4) NOT NULL,
    "volume" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "price_history_positive_prices" CHECK ("open" > 0 AND "high" > 0 AND "low" > 0 AND "close" > 0),
    CONSTRAINT "price_history_non_negative_volume" CHECK ("volume" >= 0),
    CONSTRAINT "price_history_valid_ohlc" CHECK ("high" >= "low" AND "high" >= "open" AND "high" >= "close" AND "low" <= "open" AND "low" <= "close")
);

-- CreateTable
CREATE TABLE "watchlist" (
    "id" SERIAL NOT NULL,
    "instrument_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "watchlist_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instruments_symbol_key" ON "instruments"("symbol");

-- CreateIndex
CREATE INDEX "price_history_instrument_id_date_idx" ON "price_history"("instrument_id", "date" DESC);

-- CreateIndex
CREATE INDEX "price_history_date_idx" ON "price_history"("date");

-- CreateIndex
CREATE UNIQUE INDEX "price_history_instrument_id_date_key" ON "price_history"("instrument_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "watchlist_instrument_id_key" ON "watchlist"("instrument_id");

-- AddForeignKey
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_instrument_id_fkey" FOREIGN KEY ("instrument_id") REFERENCES "instruments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
