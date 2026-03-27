"use client"

import { Card, CardContent } from "@/components/ui/card"
import { ArrowUpCircle, ArrowDownCircle, Wallet, TrendingUp } from "lucide-react"
import { cn } from "@/lib/utils"

interface SummaryCardProps {
  title: string
  amount: number
  type: 'income' | 'expense' | 'balance' | 'total'
  className?: string
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value)
}

function SummaryCard({ title, amount, type, className }: SummaryCardProps) {
  const icons = {
    income: <ArrowUpCircle className="size-6 text-emerald-600 dark:text-emerald-400" />,
    expense: <ArrowDownCircle className="size-6 text-rose-600 dark:text-rose-400" />,
    balance: <Wallet className="size-6 text-blue-600 dark:text-blue-400" />,
    total: <TrendingUp className="size-6 text-primary" />
  }

  const bgColors = {
    income: "bg-emerald-50 border-emerald-100 dark:bg-emerald-950/20 dark:border-emerald-900/50",
    expense: "bg-rose-50 border-rose-100 dark:bg-rose-950/20 dark:border-rose-900/50",
    balance: "bg-blue-50 border-blue-100 dark:bg-blue-950/20 dark:border-blue-900/50",
    total: "bg-primary/10 border-primary/20"
  }

  return (
    <Card className={cn("overflow-hidden border-2 shadow-sm transition-all hover:shadow-md", bgColors[type], className)}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between space-y-0 pb-2">
          <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">{title}</p>
          {icons[type]}
        </div>
        <div className="flex flex-col">
          <h2 className="text-3xl font-bold tracking-tight text-foreground">
            {formatCurrency(amount)}
          </h2>
          <div className="mt-1 flex items-center text-xs text-muted-foreground font-medium">
            Atualizado agora mesmo
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function SummaryCardsContainer({ income, expense, balance }: { income: number, expense: number, balance: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-3">
      <SummaryCard title="Total Entradas" amount={income} type="income" />
      <SummaryCard title="Total Saídas" amount={expense} type="expense" />
      <SummaryCard title="Saldo Atual" amount={balance} type="balance" />
    </div>
  )
}
