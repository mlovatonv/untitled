/*
  Warnings:

  - You are about to drop the `RecurringExpense` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "RecurringExpense" DROP CONSTRAINT "RecurringExpense_budgetItemId_fkey";

-- AlterTable
ALTER TABLE "IncomeSource" ADD COLUMN     "deductionAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- DropTable
DROP TABLE "RecurringExpense";
