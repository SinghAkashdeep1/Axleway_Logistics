-- CreateEnum
CREATE TYPE "InquiryType" AS ENUM ('DEMO_REQUEST', 'GENERAL_CONTACT');

-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'CLOSED');

-- CreateTable
CREATE TABLE "marketing_inquiries" (
    "id" UUID NOT NULL,
    "inquiry_type" "InquiryType" NOT NULL,
    "status" "InquiryStatus" NOT NULL DEFAULT 'NEW',
    "full_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "company_name" VARCHAR(160) NOT NULL,
    "phone" VARCHAR(32),
    "business_type" "BusinessType",
    "monthly_volume" VARCHAR(64),
    "interested_plan" VARCHAR(64),
    "message" TEXT NOT NULL,
    "source_ip" VARCHAR(64),
    "correlation_id" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "marketing_inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "marketing_inquiries_inquiry_type_status_created_at_idx" ON "marketing_inquiries"("inquiry_type", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "marketing_inquiries_email_idx" ON "marketing_inquiries"("email");
