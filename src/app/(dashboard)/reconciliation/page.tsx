
"use client"

import React, { useState, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, query, orderBy, doc, runTransaction, increment, where, getDocs, getDoc } from "firebase/firestore"
import { Loader2, Scale, CheckCircle2, Landmark, Wallet, ArrowRight, Handshake, Calendar, List, TrendingUp, Percent, ChevronDown, ChevronRight, Check, Trash2, Building2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { addMonths, format, parseISO } from "date-fns"
import { errorEmitter } from "@/firebase/error-emitter"
import { FirestorePermissionError } from "@/firebase/errors"

export default function ReconciliationPage() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  
  const [statementBalances, setStatementBalances] = useState<Record<string, string>>({})
  const [loadingAdjustments, setLoadingAdjustAdjustments] = useState<Record<string, boolean>>({})
  const [isDealDialogOpen, setIsSettlementDialogOpen] = useState(false)
  const [selectedAccount, setSelectedAccount] = useState<any>(null)
  const [isSubmittingDeal, setIsSubmittingDeal] = useState(false)
  const [expandedDeals, setExpandedDeals] = useState<Record<string, boolean>>({})

  // Estados para cálculo em tempo real do acordo
  const [dealAmount, setDealAmount] = useState<string>("")
  const [dealInstallments, setDealInstallments] = useState<string>("1")

  // Query de Contas
  const accountsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "accounts"), orderBy("name"))
  }, [db, user])
  const { data: accounts, isLoading: loadingAccounts } = useCollection(accountsQuery)

  // Query de Transações de Acordo
  const dealsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(
      collection(db, "users", user.uid, "transactions"), 
      where("categoryId", "==", "acordo")
    )
  }, [db, user])
  const { data: allDealsTransactions, isLoading: loadingDeals } = useCollection(dealsQuery)

  // Filtra apenas a primeira parcela de cada grupo para a lista principal
  const mainDeals = useMemo(() => {
    if (!allDealsTransactions) return []
    const seenGroups = new Set()
    return allDealsTransactions
      .filter(t => {
        if (t.installmentGroupId && !seenGroups.has(t.installmentGroupId)) {
          seenGroups.add(t.installmentGroupId)
          return true
        }
        return !t.installmentGroupId
      })
      .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime())
  }, [allDealsTransactions])

  const monthlyInstallment = (parseFloat(dealAmount) || 0) / (parseInt(dealInstallments) || 1)

  async function handleAdjustBalance(account: any) {
    if (!db || !user) return
    
    const actualBalance = parseFloat(statementBalances[account.id])
    if (isNaN(actualBalance)) {
      toast({ title: "Valor Inválido", description: "Informe o saldo real do extrato.", variant: "destructive" })
      return
    }

    const currentBalance = Number(account.currentBalance || 0)
    const difference = actualBalance - currentBalance

    if (difference === 0) {
      toast({ title: "Tudo Certo", description: "O saldo já está conciliado." })
      return
    }

    if (!confirm(`Deseja criar um lançamento de ajuste de R$ ${difference.toFixed(2)} para esta conta?`)) return

    setLoadingAdjustAdjustments(prev => ({ ...prev, [account.id]: true }))

    runTransaction(db, async (transaction) => {
      const accountRef = doc(db, "users", user.uid, "accounts", account.id)
      const txRef = doc(collection(db, "users", user.uid, "transactions"))

      const type = difference > 0 ? "income" : "expense"
      const absoluteAmount = Math.abs(difference)

      transaction.set(txRef, {
        description: `Ajuste de Saldo (Conciliação)`,
        amount: Number(absoluteAmount.toFixed(2)),
        type: type,
        accountId: account.id,
        categoryId: "ajuste",
        transactionDate: new Date().toISOString().split('T')[0],
        status: "cleared",
        paymentMethod: "DINHEIRO",
        userId: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      })

      transaction.update(accountRef, {
        currentBalance: increment(difference),
        updatedAt: new Date().toISOString()
      })
    })
    .then(() => {
      toast({ title: "Saldo Ajustado", description: "A conta foi conciliada com sucesso." })
      setStatementBalances(prev => {
        const next = { ...prev }
        delete next[account.id]
        return next
      })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Não foi possível ajustar o saldo.", variant: "destructive" })
    })
    .finally(() => {
      setLoadingAdjustAdjustments(prev => ({ ...prev, [account.id]: false }))
    })
  }

  async function handleCreateDeal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !selectedAccount) return

    setIsSubmittingDeal(true)
    const formData = new FormData(event.currentTarget)
    const totalAmount = Number(formData.get("amount") as string || "0")
    const interestRate = formData.get("interestRate") ? Number(formData.get("interestRate")) : null
    const installmentsCount = parseInt(formData.get("installments") as string || "1")
    const startDateStr = formData.get("startDate") as string
    const description = formData.get("description") as string
    const type = formData.get("type") as "income" | "expense"

    const installmentValue = Number((totalAmount / installmentsCount).toFixed(2))
    const startDateVal = parseISO(startDateStr)
    const groupId = doc(collection(db, "users", user.uid, "transactions")).id

    runTransaction(db, async (transaction) => {
      for (let i = 0; i < installmentsCount; i++) {
        const currentDate = addMonths(startDateVal, i)
        const txRef = doc(collection(db, "users", user.uid, "transactions"))
        
        transaction.set(txRef, {
          description: `Acordo: ${description}`,
          amount: installmentValue,
          interestRate: interestRate,
          type: type,
          accountId: selectedAccount.id,
          categoryId: "acordo",
          transactionDate: format(currentDate, "yyyy-MM-dd"),
          status: "pending",
          installmentNumber: i + 1,
          totalInstallments: installmentsCount,
          installmentGroupId: groupId,
          paymentMethod: "DINHEIRO",
          userId: user.uid,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        })
      }
    })
    .then(() => {
      toast({ title: "Acordo Criado", description: `${installmentsCount} parcelas foram geradas no extrato.` })
      setIsSettlementDialogOpen(false)
      setDealAmount("")
      setDealInstallments("1")
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Não foi possível criar o acordo.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmittingDeal(false)
    })
  }

  async function handleClearTransaction(tx: any) {
    if (!db || !user) return
    runTransaction(db, async (transaction) => {
      const txRef = doc(db, "users", user.uid, "transactions", tx.id)
      const accountRef = doc(db, "users", user.uid, "accounts", tx.accountId)
      const amount = Number(tx.amount)
      const balanceChange = tx.type === 'income' ? amount : -amount
      transaction.update(txRef, { status: "cleared", updatedAt: new Date().toISOString() })
      transaction.update(accountRef, { currentBalance: increment(balanceChange), updatedAt: new Date().toISOString() })
    })
    .then(() => {
      toast({ title: "Confirmado", description: "Parcela do acordo efetivada!" })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Não foi possível confirmar.", variant: "destructive" })
    })
  }

  async function handleDeleteDeal(id: string, deleteGroup: boolean = true) {
    if (!db || !user) return
    
    try {
      const txRef = doc(db, "users", user.uid, "transactions", id)
      const txSnap = await getDoc(txRef)
      if (!txSnap.exists()) return
      const txData = txSnap.data() as any

      const isGroup = !!txData.installmentGroupId && deleteGroup
      const confirmMsg = isGroup 
        ? "Deseja cancelar TODA esta renegociação? O saldo das parcelas já pagas será estornado."
        : "Deseja excluir apenas esta parcela do acordo?"

      if (!window.confirm(confirmMsg)) return

      // Obter documentos para exclusão ANTES da transação
      let docsToDelete = [txSnap]
      if (isGroup) {
        const q = query(collection(db, "users", user.uid, "transactions"), where("installmentGroupId", "==", txData.installmentGroupId))
        const groupSnap = await getDocs(q)
        docsToDelete = groupSnap.docs
      }

      runTransaction(db, async (transaction) => {
        for (const d of docsToDelete) {
          const dData = d.data() as any
          if (dData.status === "cleared") {
            const accountRef = doc(db, "users", user.uid, "accounts", dData.accountId)
            const estorno = dData.type === 'income' ? -Number(dData.amount) : Number(dData.amount)
            transaction.update(accountRef, { currentBalance: increment(estorno), updatedAt: new Date().toISOString() })
          }
          transaction.delete(d.ref)
        }
      })
      .then(() => {
        toast({ title: "Sucesso", description: isGroup ? "Acordo cancelado." : "Parcela excluída." })
      })
      .catch((error) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: txRef.path,
          operation: 'delete',
        }))
      })
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível excluir.", variant: "destructive" })
    }
  }

  const toggleDealExpansion = (dealId: string) => {
    setExpandedDeals(prev => ({
      ...prev,
      [dealId]: !prev[dealId]
    }))
  }

  if (!user) return null

  return (
    <div className="space-y-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2 text-primary">
            <Scale className="size-8" /> Acertos e Acordos
          </h2>
          <p className="text-muted-foreground">Compare saldos, realize ajustes rápidos ou formalize acordos parcelados.</p>
        </div>
        <Dialog open={isDealDialogOpen} onOpenChange={setIsSettlementDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary h-11 shadow-lg">
              <Handshake className="size-5 mr-2" /> Novo Acordo / Renegociação
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[550px]">
            <form onSubmit={handleCreateDeal}>
              <DialogHeader>
                <DialogTitle>Renegociação de Dívida / Acordo</DialogTitle>
                <DialogDescription>Crie um cronograma de pagamentos para uma pendência.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Conta Associada</Label>
                  <select 
                    name="accountId" 
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    required
                    onChange={(e) => setSelectedAccount(accounts?.find(a => a.id === e.target.value))}
                  >
                    <option value="">Selecione a conta...</option>
                    {accounts?.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label>Descrição do Acordo</Label>
                  <Input name="description" placeholder="Ex: Renegociação Cartão Itaú" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Valor Total (R$)</Label>
                    <Input 
                      name="amount" 
                      type="number" 
                      step="0.01" 
                      placeholder="0,00" 
                      value={dealAmount}
                      onChange={(e) => setDealAmount(e.target.value)}
                      required 
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label>Tipo de Lançamento</Label>
                    <select name="type" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" required>
                      <option value="expense">Saída (Pagar)</option>
                      <option value="income">Entrada (Receber)</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="grid gap-2">
                    <Label>Parcelas</Label>
                    <div className="relative">
                      <List className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input 
                        name="installments" 
                        type="number" 
                        min="1" 
                        max="120" 
                        value={dealInstallments}
                        onChange={(e) => setDealInstallments(e.target.value)}
                        className="pl-10" 
                        required 
                      />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label>Taxa Juros (%)</Label>
                    <div className="relative">
                      <Percent className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input name="interestRate" type="number" step="0.01" placeholder="0,00" className="pl-10" />
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label>1ª Parcela</Label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input name="startDate" type="date" defaultValue={new Date().toISOString().split('T')[0]} className="pl-10" required />
                    </div>
                  </div>
                </div>

                {/* Resumo do Cálculo da Parcela */}
                <div className="mt-2 p-4 bg-primary/5 border border-primary/20 rounded-xl space-y-1">
                  <p className="text-[10px] font-bold uppercase text-primary flex items-center gap-1">
                    <TrendingUp className="size-3" /> Resumo das Parcelas
                  </p>
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-muted-foreground">Valor Mensal:</span>
                    <span className="text-lg font-bold text-primary">
                      {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyInstallment)}
                    </span>
                  </div>
                  <p className="text-[9px] text-muted-foreground italic">
                    * {dealInstallments}x de {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(monthlyInstallment)}
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsSettlementDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={isSubmittingDeal}>
                  {isSubmittingDeal && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Gerar Acordo
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-6">
        <h3 className="text-lg font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <Landmark className="size-5" /> Conciliação Bancária
        </h3>
        {loadingAccounts ? (
          <div className="flex justify-center py-10">
            <Loader2 className="size-10 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {accounts?.map((acc: any) => {
              const actual = parseFloat(statementBalances[acc.id] || "0")
              const diff = isNaN(actual) ? 0 : actual - Number(acc.currentBalance || 0)
              const isAdjusting = loadingAdjustments[acc.id]

              return (
                <Card key={acc.id} className="border-2 shadow-sm overflow-hidden hover:border-primary/50 transition-all">
                  <CardHeader className="bg-muted/30 pb-4 border-b">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="bg-primary/10 p-2 rounded-lg text-primary">
                          <Landmark className="size-5" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{acc.name}</CardTitle>
                          <CardDescription>{acc.bankName}</CardDescription>
                        </div>
                      </div>
                      <CheckCircle2 className={cn("size-6", diff === 0 && statementBalances[acc.id] ? "text-emerald-500" : "text-muted-foreground/20")} />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-6 space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Saldo no Sistema</Label>
                        <p className="text-xl font-bold font-mono">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(acc.currentBalance)}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-primary">Saldo no Extrato (Real)</Label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-bold">R$</span>
                          <Input 
                            type="number" 
                            step="0.01" 
                            placeholder="0,00" 
                            className="pl-9 font-bold border-2 focus:border-primary"
                            value={statementBalances[acc.id] || ""}
                            onChange={(e) => setStatementBalances({ ...statementBalances, [acc.id]: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className={cn(
                      "p-4 rounded-xl border-2 border-dashed flex items-center justify-between transition-all",
                      diff === 0 ? "bg-muted/50 border-muted" : (diff > 0 ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200")
                    )}>
                      <div className="flex items-center gap-3">
                        <div className={cn("p-2 rounded-full", diff === 0 ? "bg-muted" : (diff > 0 ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"))}>
                          <Scale className="size-4" />
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase opacity-60">Diferença</p>
                          <p className={cn("text-lg font-bold font-mono", diff === 0 ? "text-muted-foreground" : (diff > 0 ? "text-emerald-600" : "text-rose-600"))}>
                            {diff > 0 ? "+" : ""} {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(diff)}
                          </p>
                        </div>
                      </div>
                      {diff !== 0 && statementBalances[acc.id] && (
                        <Button 
                          size="sm" 
                          onClick={() => handleAdjustBalance(acc)} 
                          disabled={isAdjusting}
                          className={cn("shadow-lg", diff > 0 ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700")}
                        >
                          {isAdjusting ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4 mr-2" />}
                          Ajustar
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      <div className="space-y-6">
        <h3 className="text-lg font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <Handshake className="size-5" /> Acordos e Renegociações Ativos
        </h3>
        
        <Card className="border-2 shadow-sm overflow-hidden">
          <CardContent className="p-0">
            <Table>
              <TableHeader className="bg-muted/30">
                <TableRow>
                  <TableHead className="pl-6">Última Att.</TableHead>
                  <TableHead>Descrição do Acordo</TableHead>
                  <TableHead>Banco/Conta</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Valor Parcela</TableHead>
                  <TableHead>Parcelas</TableHead>
                  <TableHead className="text-right pr-6">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingDeals ? (
                  <TableRow><TableCell colSpan={7} className="h-32 text-center"><Loader2 className="size-8 animate-spin mx-auto text-primary" /></TableCell></TableRow>
                ) : mainDeals.length > 0 ? (
                  mainDeals.map((deal: any) => {
                    const isExpanded = expandedDeals[deal.id]
                    const account = accounts?.find(a => a.id === deal.accountId)
                    const relatedInstallments = allDealsTransactions?.filter(t => t.installmentGroupId === deal.installmentGroupId).sort((a,b) => a.installmentNumber - b.installmentNumber) || []
                    const paidCount = relatedInstallments.filter(t => t.status === 'cleared').length
                    const totalCount = relatedInstallments.length
                    const progressValue = totalCount > 0 ? (paidCount / totalCount) * 100 : 0
                    const isIncome = deal.type === 'income'

                    return (
                      <React.Fragment key={deal.id}>
                        <TableRow 
                          className="hover:bg-muted/10 cursor-pointer group" 
                          onClick={() => toggleDealExpansion(deal.id)}
                        >
                          <TableCell className="pl-6 text-muted-foreground text-[11px]">
                            {new Date(deal.updatedAt || deal.createdAt).toLocaleDateString('pt-BR')}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-semibold text-sm flex items-center gap-2">
                                {isIncome ? <ArrowRight className="size-3 text-emerald-500" /> : <ArrowRight className="size-3 text-rose-500 rotate-180" />}
                                {deal.description}
                              </span>
                              <span className="text-[10px] text-primary font-bold flex items-center gap-1 mt-1">
                                <List className="size-3" />
                                Grupo de {deal.totalInstallments}x
                                {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2 text-xs">
                              <Building2 className="size-3 text-muted-foreground" />
                              {account?.name || "N/A"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn("text-[10px]", isIncome ? "border-emerald-500 text-emerald-600 bg-emerald-50" : "border-rose-500 text-rose-600 bg-rose-50")}>
                              {isIncome ? "Entrada" : "Saída"}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-bold text-sm">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(deal.amount)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1 w-24">
                              <div className="flex justify-between text-[9px] font-bold text-muted-foreground">
                                <span>{paidCount}/{totalCount}</span>
                                <span>{Math.round(progressValue)}%</span>
                              </div>
                              <Progress value={progressValue} className="h-1 bg-muted" />
                            </div>
                          </TableCell>
                          <TableCell className="text-right pr-6" onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="size-8 text-rose-600" onClick={() => handleDeleteDeal(deal.id)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow className="bg-muted/10">
                            <TableCell colSpan={7} className="p-0 border-b">
                              <div className="p-8 space-y-8 animate-in slide-in-from-top-2 duration-300">
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Wallet className="size-3" /> Vlr. Parcela</p>
                                    <p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(deal.amount)}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Percent className="size-3" /> Taxa de Juros</p>
                                    <p className="text-lg font-bold">{deal.interestRate ? `${deal.interestRate}%` : '0%'}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><TrendingUp className="size-3" /> Total Negociado</p>
                                    <p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(deal.amount * totalCount)}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Landmark className="size-3" /> Banco Alvo</p>
                                    <p className="text-lg font-bold text-primary uppercase">{account?.bankName || "N/A"}</p>
                                  </div>
                                </div>

                                <div className="border rounded-xl bg-background shadow-inner overflow-hidden">
                                  <Table>
                                    <TableHeader className="bg-muted/20">
                                      <TableRow className="hover:bg-transparent border-0">
                                        <TableHead className="w-12 text-center text-[10px] font-bold uppercase">#</TableHead>
                                        <TableHead className="text-[10px] font-bold uppercase">Vencimento</TableHead>
                                        <TableHead className="text-[10px] font-bold uppercase">Valor</TableHead>
                                        <TableHead className="text-[10px] font-bold uppercase">Status</TableHead>
                                        <TableHead className="text-right pr-6 text-[10px] font-bold uppercase">Ações</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {relatedInstallments.map((inst: any) => (
                                        <TableRow key={inst.id} className="hover:bg-muted/5">
                                          <TableCell className="text-center font-bold text-muted-foreground">{inst.installmentNumber}</TableCell>
                                          <TableCell className="font-mono text-xs">{new Date(inst.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</TableCell>
                                          <TableCell className="font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(inst.amount)}</TableCell>
                                          <TableCell>
                                            {inst.status === 'cleared' ? (
                                              <Badge className="bg-emerald-500 h-6">Efetivada</Badge>
                                            ) : (
                                              <Badge variant="secondary" className="text-rose-600 h-6">Pendente</Badge>
                                            )}
                                          </TableCell>
                                          <TableCell className="text-right pr-6">
                                            <div className="flex justify-end gap-2">
                                              {inst.status !== 'cleared' && (
                                                <Button size="sm" variant="ghost" className="h-8 text-[10px] font-bold text-primary uppercase" onClick={() => handleClearTransaction(inst)}>Efetivar</Button>
                                              )}
                                              <Button variant="ghost" size="icon" className="size-7 text-rose-600" onClick={() => handleDeleteDeal(inst.id, false)}>
                                                <Trash2 className="size-3" />
                                              </Button>
                                            </div>
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    )
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                      Nenhum acordo ou renegociação ativa no momento.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
