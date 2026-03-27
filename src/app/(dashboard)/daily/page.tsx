
"use client"

import React, { useState } from "react"
import { SummaryCardsContainer } from "@/components/dashboard/summary-cards"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Plus, Search, Trash2, Edit2, Loader2, ArrowUpCircle, ArrowDownCircle, FilterX, Check, Landmark, Building2, Hash, ArrowRightLeft, ChevronDown, ChevronRight, List, Calendar, Wallet, TrendingUp, Percent, User, CreditCard, Clock, ChevronUp, SlidersHorizontal } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useFirestore, useCollection, useUser, useMemoFirebase } from "@/firebase"
import { collection, addDoc, query, orderBy, doc, runTransaction, increment, getDoc, getDocs, where } from "firebase/firestore"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
import { addMonths, format, parseISO } from "date-fns"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { Progress } from "@/components/ui/progress"
import { errorEmitter } from "@/firebase/error-emitter"
import { FirestorePermissionError } from "@/firebase/errors"

export default function DailyMovementsPage() {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  
  // Filtros
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [accountFilter, setAccountFilter] = useState("all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("all")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isTransferDialogOpen, setIsTransferDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState<any>(null)
  const [movementType, setMovementType] = useState<"income" | "expense">("expense")
  const [isInstallment, setIsInstallment] = useState(false)
  const [expandedTxs, setExpandedTxs] = useState<Record<string, boolean>>({})
  const [paymentMethod, setPaymentMethod] = useState<string>("DINHEIRO")

  const txCollection = useMemoFirebase(() => {
    if (!db || !user) return null
    return collection(db, "users", user.uid, "transactions")
  }, [db, user])

  const txQuery = useMemoFirebase(() => {
    if (!txCollection) return null
    return query(txCollection, orderBy("transactionDate", "desc"))
  }, [txCollection])

  const { data: transactions, isLoading: loadingTx } = useCollection(txQuery)

  const accountsQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "accounts"), orderBy("name"))
  }, [db, user])

  const { data: accounts } = useCollection(accountsQuery)

  const categoriesQuery = useMemoFirebase(() => {
    if (!db || !user) return null
    return query(collection(db, "users", user.uid, "categories"), orderBy("name"))
  }, [db, user])

  const { data: categories } = useCollection(categoriesQuery)

  async function handleAddMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !txCollection) return

    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const totalAmount = Number(formData.get("amount") as string || "0")
    const interestRate = formData.get("interestRate") ? Number(formData.get("interestRate")) : null
    const accountId = formData.get("accountId") as string
    const type = formData.get("type") as "income" | "expense"
    const startDateStr = formData.get("date") as string
    const installmentsCount = isInstallment ? parseInt(formData.get("installments") as string || "1") : 1
    
    const installmentValue = installmentsCount > 0 ? (totalAmount / installmentsCount) : totalAmount
    const startDateVal = parseISO(startDateStr)
    const groupId = installmentsCount > 1 ? doc(txCollection).id : null

    runTransaction(db, async (transaction) => {
      const isSingleEntry = installmentsCount === 1

      for (let i = 0; i < installmentsCount; i++) {
        const currentDate = addMonths(startDateVal, i)
        const txRef = doc(txCollection)
        
        const newTx = {
          description: formData.get("description") as string,
          amount: Number(installmentValue.toFixed(2)),
          interestRate: interestRate,
          type: type,
          accountId: accountId,
          categoryId: formData.get("categoryId") as string,
          paymentMethod: formData.get("paymentMethod") as string || "DINHEIRO",
          paymentDetail: formData.get("paymentDetail") as string || "",
          recipientName: formData.get("recipientName") as string || "",
          transactionDate: format(currentDate, "yyyy-MM-dd"),
          status: isSingleEntry ? "cleared" : "pending",
          installmentNumber: i + 1,
          totalInstallments: installmentsCount,
          installmentGroupId: groupId,
          userId: user.uid,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
        
        transaction.set(txRef, { ...newTx })

        if (isSingleEntry && accountId) {
          const accountRef = doc(db, "users", user.uid, "accounts", accountId)
          const balanceChange = type === 'income' ? totalAmount : -totalAmount
          transaction.update(accountRef, { 
            currentBalance: increment(balanceChange),
            updatedAt: new Date().toISOString() 
          })
        }
      }
    })
    .then(() => {
      setIsDialogOpen(false)
      setIsInstallment(false)
      setPaymentMethod("DINHEIRO")
      toast({ title: "Sucesso", description: installmentsCount > 1 ? "Parcelas geradas." : "Lançamento efetivado." })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha ao salvar.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmitting(false)
    })
  }

  async function handleUpdateMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !editingTransaction) return

    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const newAmount = Number(formData.get("amount") as string || "0")
    const newInterestRate = formData.get("interestRate") ? Number(formData.get("interestRate")) : null
    const newAccountId = formData.get("accountId") as string
    const newCategoryId = formData.get("categoryId") as string
    const newDescription = formData.get("description") as string
    const newDate = formData.get("date") as string
    const newPaymentMethod = formData.get("paymentMethod") as string
    const newPaymentDetail = formData.get("paymentDetail") as string
    const newRecipientName = formData.get("recipientName") as string

    runTransaction(db, async (transaction) => {
      const txRef = doc(db, "users", user.uid, "transactions", editingTransaction.id)
      const oldTxSnap = await transaction.get(txRef)
      if (!oldTxSnap.exists()) return

      const oldData = oldTxSnap.data() as any
      
      if (oldData.status === 'cleared') {
        const oldAccountRef = doc(db, "users", user.uid, "accounts", oldData.accountId)
        const estorno = oldData.type === 'income' ? -oldData.amount : oldData.amount
        transaction.update(oldAccountRef, { currentBalance: increment(estorno) })
      }

      transaction.update(txRef, {
        description: newDescription,
        amount: newAmount,
        interestRate: newInterestRate,
        accountId: newAccountId,
        categoryId: newCategoryId,
        transactionDate: newDate,
        paymentMethod: newPaymentMethod,
        paymentDetail: newPaymentDetail,
        recipientName: newRecipientName,
        updatedAt: new Date().toISOString()
      })

      if (oldData.status === 'cleared') {
        const newAccountRef = doc(db, "users", user.uid, "accounts", newAccountId)
        const aplicacao = oldData.type === 'income' ? newAmount : -newAmount
        transaction.update(newAccountRef, { currentBalance: increment(aplicacao) })
      }
    })
    .then(() => {
      setIsEditDialogOpen(false)
      setEditingTransaction(null)
      toast({ title: "Sucesso", description: "Lançamento atualizado." })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha ao atualizar.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmitting(false)
    })
  }

  async function handleTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!db || !user || !accounts) return

    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)
    const amount = Number(formData.get("amount") as string || "0")
    const fromAccountId = formData.get("fromAccountId") as string
    const toAccountId = formData.get("toAccountId") as string
    const date = formData.get("date") as string
    const description = formData.get("description") as string || "Transferência"

    if (fromAccountId === toAccountId) {
      toast({ title: "Erro", description: "Contas iguais.", variant: "destructive" })
      setIsSubmitting(false)
      return
    }

    runTransaction(db, async (transaction) => {
      const fromAccountRef = doc(db, "users", user.uid, "accounts", fromAccountId)
      const toAccountRef = doc(db, "users", user.uid, "accounts", toAccountId)
      const fromSnap = await transaction.get(fromAccountRef)
      const toSnap = await transaction.get(toAccountRef)
      if (!fromSnap.exists() || !toSnap.exists()) throw "Conta não encontrada"

      const fromData = fromSnap.data() as any
      const toData = toSnap.data() as any

      const expenseRef = doc(collection(db, "users", user.uid, "transactions"))
      transaction.set(expenseRef, {
        description: `Transf. p/ ${toData.name}: ${description}`,
        amount: amount,
        type: 'expense',
        accountId: fromAccountId,
        categoryId: 'transferencia',
        transactionDate: date,
        status: 'cleared',
        userId: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      })

      const incomeRef = doc(collection(db, "users", user.uid, "transactions"))
      transaction.set(incomeRef, {
        description: `Transf. de ${fromData.name}: ${description}`,
        amount: amount,
        type: 'income',
        accountId: toAccountId,
        categoryId: 'transferencia',
        transactionDate: date,
        status: 'cleared',
        userId: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      })

      transaction.update(fromAccountRef, { currentBalance: increment(-amount), updatedAt: new Date().toISOString() })
      transaction.update(toAccountRef, { currentBalance: increment(amount), updatedAt: new Date().toISOString() })
    })
    .then(() => {
      setIsTransferDialogOpen(false)
      toast({ title: "Sucesso", description: "Transferência realizada." })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Falha na transferência.", variant: "destructive" })
    })
    .finally(() => {
      setIsSubmitting(false)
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
      toast({ title: "Confirmado", description: "Movimentação efetivada!" })
    })
    .catch((error) => {
      toast({ title: "Erro", description: "Não foi possível confirmar.", variant: "destructive" })
    })
  }

  async function handleDelete(id: string, deleteGroup: boolean = false) {
    if (!db || !user) return
    
    try {
      const txRef = doc(db, "users", user.uid, "transactions", id)
      const txSnap = await getDoc(txRef)
      if (!txSnap.exists()) return
      const txData = txSnap.data() as any

      const isGroup = !!txData.installmentGroupId && deleteGroup
      const confirmMsg = isGroup 
        ? "Deseja excluir TODAS as parcelas deste grupo? O saldo das que já foram pagas/recebidas será estornado."
        : "Tem certeza que deseja excluir este lançamento? O saldo será estornado se o valor já tiver sido pago/recebido."

      if (!window.confirm(confirmMsg)) return

      // Obter os documentos para exclusão ANTES da transação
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
        toast({ title: "Sucesso", description: isGroup ? "Grupo excluído." : "Lançamento excluído." })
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

  const toggleTxExpansion = (txId: string) => {
    setExpandedTxs(prev => ({
      ...prev,
      [txId]: !prev[txId]
    }))
  }

  const filteredTx = transactions?.filter(t => {
    const matchesSearch = t.description?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = typeFilter === "all" || t.type === typeFilter
    const matchesAccount = accountFilter === "all" || t.accountId === accountFilter
    const matchesCategory = categoryFilter === "all" || t.categoryId === categoryFilter
    const matchesStatus = statusFilter === "all" || t.status === statusFilter
    const matchesPayment = paymentMethodFilter === "all" || t.paymentMethod === paymentMethodFilter
    
    const txDate = t.transactionDate
    const matchesStart = !startDate || txDate >= startDate
    const matchesEnd = !endDate || txDate <= endDate

    const isMainOperation = !t.installmentGroupId || t.installmentNumber === 1
    return matchesSearch && matchesType && matchesAccount && matchesCategory && matchesStatus && matchesPayment && matchesStart && matchesEnd && isMainOperation
  }) || []

  const totalIncome = transactions?.filter(t => t.type === 'income' && t.status === 'cleared').reduce((acc, c) => acc + (Number(c.amount) || 0), 0) || 0
  const totalExpense = transactions?.filter(t => t.type === 'expense' && t.status === 'cleared').reduce((acc, c) => acc + (Number(c.amount) || 0), 0) || 0
  
  const summaryBalance = accountFilter === "all" ? (accounts?.reduce((acc, c: any) => acc + (Number(c.currentBalance) || 0), 0) || 0) : (accounts?.find(a => a.id === accountFilter)?.currentBalance || 0)

  const clearFilters = () => {
    setSearchTerm("")
    setTypeFilter("all")
    setAccountFilter("all")
    setCategoryFilter("all")
    setStatusFilter("all")
    setPaymentMethodFilter("all")
    setStartDate("")
    setEndDate("")
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold tracking-tight font-headline text-primary">Movimentações</h2>
            <p className="text-muted-foreground">Entradas, saídas e transferências.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={clearFilters} className="text-muted-foreground">
              <FilterX className="mr-2 size-4" /> Limpar Filtros
            </Button>
            <Dialog open={isTransferDialogOpen} onOpenChange={setIsTransferDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="lg" className="border-2 border-primary text-primary hover:bg-primary/5">
                  <ArrowRightLeft className="mr-2 size-4" /> Transferir
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[450px]">
                <form onSubmit={handleTransfer}>
                  <DialogHeader>
                    <DialogTitle>Transferência</DialogTitle>
                    <DialogDescription>Mova dinheiro entre suas contas.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label>Origem</Label>
                      <Select name="fromAccountId" required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                          {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name} (R$ {acc.currentBalance.toFixed(2)})</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label>Destino</Label>
                      <Select name="toAccountId" required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                          {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name} (R$ {acc.currentBalance.toFixed(2)})</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>Valor (R$)</Label>
                        <Input name="amount" type="number" step="0.01" placeholder="0,00" required />
                      </div>
                      <div className="grid gap-2">
                        <Label>Data</Label>
                        <Input name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} required />
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsTransferDialogOpen(false)}>Cancelar</Button>
                    <Button type="submit" disabled={isSubmitting}>Transferir</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button size="lg" className="shadow-xl bg-primary">
                  <Plus className="mr-2 size-5" /> Novo Lançamento
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[550px]">
                <form onSubmit={handleAddMovement}>
                  <DialogHeader>
                    <DialogTitle>Novo Lançamento</DialogTitle>
                    <DialogDescription>Preencha os dados da movimentação.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-6">
                    <div className="grid gap-2">
                      <Label>Tipo</Label>
                      <Tabs value={movementType} onValueChange={(v) => setMovementType(v as any)} className="w-full">
                        <TabsList className="grid w-full grid-cols-2">
                          <TabsTrigger value="expense" className="data-[state=active]:bg-rose-600 data-[state=active]:text-white">Saída</TabsTrigger>
                          <TabsTrigger value="income" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">Entrada</TabsTrigger>
                        </TabsList>
                        <input type="hidden" name="type" value={movementType} />
                      </Tabs>
                    </div>
                    <div className="grid gap-2">
                      <Label>Descrição</Label>
                      <Input name="description" placeholder="Ex: Mercado, Salário..." required />
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="grid gap-2">
                        <Label>Valor (R$)</Label>
                        <Input name="amount" type="number" step="0.01" placeholder="0,00" required />
                      </div>
                      <div className="grid gap-2">
                        <Label>Taxa Juros (%)</Label>
                        <Input name="interestRate" type="number" step="0.01" placeholder="0,00" />
                      </div>
                      <div className="grid gap-2">
                        <Label>Data</Label>
                        <Input name="date" type="date" defaultValue={new Date().toISOString().split('T')[0]} required />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>Método de Pagamento</Label>
                        <Select name="paymentMethod" value={paymentMethod} onValueChange={setPaymentMethod}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                            <SelectItem value="PIX">PIX</SelectItem>
                            <SelectItem value="CARTÃO">Cartão</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {(paymentMethod === "PIX" || paymentMethod === "CARTÃO") && (
                        <div className="grid gap-2">
                          <Label>{paymentMethod === "PIX" ? "Chave PIX" : "Número do Cartão"}</Label>
                          <Input name="paymentDetail" placeholder={paymentMethod === "PIX" ? "CPF, E-mail, Celular..." : "Final do cartão..."} />
                        </div>
                      )}
                    </div>

                    <div className="grid gap-2">
                      <Label>Nome do Destinatário / Favorecido</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input name="recipientName" className="pl-10" placeholder="Opcional" />
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 bg-muted/50 p-3 rounded-lg border">
                      <Checkbox id="isInstallment" checked={isInstallment} onCheckedChange={(v) => setIsInstallment(v as boolean)} />
                      <Label htmlFor="isInstallment" className="flex-1 cursor-pointer font-bold text-sm">Parcelar?</Label>
                      {isInstallment && (
                        <div className="flex items-center gap-2">
                          <Input name="installments" type="number" min="2" max="60" defaultValue="2" className="w-16 h-8 text-center" />
                          <span className="text-xs text-muted-foreground">x</span>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="grid gap-2">
                        <Label>Conta</Label>
                        <Select name="accountId" required>
                          <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                          <SelectContent>
                            {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid gap-2">
                        <Label>Categoria</Label>
                        <Select name="categoryId" required>
                          <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                          <SelectContent>
                            {categories?.filter(c => c.type === movementType).map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
                    <Button type="submit" disabled={isSubmitting}>Salvar</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        <SummaryCardsContainer income={totalIncome} expense={totalExpense} balance={summaryBalance} />
      </div>

      <Card className="border-2 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/30 border-b pb-4">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 items-end">
              <div className="space-y-2 sm:col-span-2">
                <Label className="text-xs font-bold uppercase text-muted-foreground">Busca</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input placeholder="Filtrar por descrição..." className="pl-10 h-10 border-2" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-muted-foreground">De</Label>
                <Input type="date" className="h-10 border-2" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase text-muted-foreground">Até</Label>
                <Input type="date" className="h-10 border-2" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>

              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  className={cn("h-10 border-2 gap-2 flex-1", showAdvancedFilters && "bg-primary text-primary-foreground border-primary hover:bg-primary/90")}
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                >
                  <SlidersHorizontal className="size-4" />
                  {showAdvancedFilters ? "Filtros" : "Mais Filtros"}
                  {showAdvancedFilters ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </Button>
              </div>
            </div>

            {showAdvancedFilters && (
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 pt-4 border-t border-dashed animate-in slide-in-from-top-2 duration-300">
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Tipo</Label>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os tipos</SelectItem>
                      <SelectItem value="income">Entradas</SelectItem>
                      <SelectItem value="expense">Saídas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Status</Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos os status</SelectItem>
                      <SelectItem value="pending">Pendentes</SelectItem>
                      <SelectItem value="cleared">Efetivados</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Conta</Label>
                  <Select value={accountFilter} onValueChange={setAccountFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as contas</SelectItem>
                      {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Categoria</Label>
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas categorias</SelectItem>
                      {categories?.map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase text-muted-foreground">Forma</Label>
                  <Select value={paymentMethodFilter} onValueChange={setPaymentMethodFilter}>
                    <SelectTrigger className="h-10 border-2"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas formas</SelectItem>
                      <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                      <SelectItem value="PIX">PIX</SelectItem>
                      <SelectItem value="CARTÃO">Cartão</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-6 w-[100px]">Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Favorecido</TableHead>
                <TableHead>Forma</TableHead>
                <TableHead>Info. Pag.</TableHead>
                <TableHead>Banco</TableHead>
                <TableHead>Agência</TableHead>
                <TableHead>Nº Conta</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead className="text-right pr-6">Status / Ação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingTx ? (
                <TableRow><TableCell colSpan={10} className="h-32 text-center"><Loader2 className="size-8 animate-spin mx-auto text-primary" /></TableCell></TableRow>
              ) : filteredTx.map((tx: any) => {
                const isPending = tx.status === 'pending'
                const isIncome = tx.type === 'income'
                const isInstallmentTx = tx.totalInstallments > 1
                const account = accounts?.find(a => a.id === tx.accountId)
                const isExpanded = expandedTxs[tx.id]
                const relatedInstallments = isInstallmentTx && tx.installmentGroupId ? transactions?.filter(t => t.installmentGroupId === tx.installmentGroupId).sort((a,b) => a.installmentNumber - b.installmentNumber) : []
                const totalGroupAmount = relatedInstallments?.reduce((acc, c) => acc + c.amount, 0) || 0
                const paidCount = relatedInstallments?.filter(t => t.status === 'cleared').length || 0
                const totalCount = relatedInstallments?.length || 0
                const progressValue = totalCount > 0 ? (paidCount / totalCount) * 100 : 0
                const nextInstallment = relatedInstallments?.find(t => t.status === 'pending')

                return (
                  <React.Fragment key={tx.id}>
                    <TableRow 
                      className={cn("hover:bg-muted/10 group", isInstallmentTx && "cursor-pointer")} 
                      onClick={() => isInstallmentTx && toggleTxExpansion(tx.id)}
                    >
                      <TableCell className="pl-6 text-muted-foreground text-[11px]">
                        {new Date(tx.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-semibold text-sm flex items-center gap-2">
                            {isIncome ? <ArrowUpCircle className="size-3 text-emerald-500" /> : <ArrowDownCircle className="size-3 text-rose-500" />}
                            {tx.description}
                          </span>
                          {isInstallmentTx && (
                            <span className="text-[10px] text-primary font-bold flex items-center gap-1 mt-1">
                              <List className="size-3" />
                              ({tx.totalInstallments}x)
                              {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground font-medium">{tx.recipientName || "-"}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] py-0 h-5">
                          {tx.paymentMethod === 'CARTÃO' ? <CreditCard className="size-2.5 mr-1" /> : (tx.paymentMethod === 'PIX' ? <Hash className="size-2.5 mr-1" /> : <Wallet className="size-2.5 mr-1" />)}
                          {tx.paymentMethod}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-[11px] font-mono text-muted-foreground">{tx.paymentDetail || "-"}</span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-xs">
                          <Building2 className="size-3 text-muted-foreground" />
                          {account?.bankName || "Dinheiro"}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {account?.agency || "-"}
                        </span>
                      </TableCell>
                      <TableCell>
                         <span className="text-[11px] font-mono text-muted-foreground">{account?.accountNumber || "-"}</span>
                      </TableCell>
                      <TableCell className={`font-bold text-sm ${isIncome ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}
                      </TableCell>
                      <TableCell className="text-right pr-6" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-2">
                          {isPending ? (
                            <Button size="sm" variant="outline" className={cn("h-7 px-2 border-2 text-[10px]", isInstallmentTx ? (isIncome ? "border-sky-400 text-sky-500 bg-sky-50" : "border-rose-600 text-rose-600 bg-rose-50") : "border-primary text-primary")} onClick={() => handleClearTransaction(tx)}>
                              {isInstallmentTx ? (isIncome ? 'A Receber' : 'A Pagar') : <Check className="size-3" />}
                            </Button>
                          ) : (
                            <Badge variant="outline" className={`h-7 border-2 text-[10px] ${isIncome ? 'border-emerald-500 text-emerald-600 bg-emerald-50' : 'border-orange-500 text-orange-600 bg-orange-50'}`}>
                              {isIncome ? 'Recebido' : 'PAGO'}
                            </Badge>
                          )}
                          <Button variant="ghost" size="icon" className="size-7 text-primary" onClick={() => { setEditingTransaction(tx); setPaymentMethod(tx.paymentMethod || "DINHEIRO"); setIsEditDialogOpen(true); }}>
                            <Edit2 className="size-3" />
                          </Button>
                          <Button variant="ghost" size="icon" className="size-7 text-rose-600" onClick={() => handleDelete(tx.id, true)}>
                            <Trash2 className="size-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    {isExpanded && tx.installmentGroupId && (
                      <TableRow className="bg-muted/10">
                        <TableCell colSpan={10} className="p-0 border-b">
                          <div className="p-8 space-y-8 animate-in slide-in-from-top-2 duration-300">
                            <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Wallet className="size-3" /> Principal</p>
                                <p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(tx.amount)}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><TrendingUp className="size-3" /> Total do Grupo</p>
                                <p className="text-lg font-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalGroupAmount)}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Percent className="size-3" /> Taxa de Juros</p>
                                <p className="text-lg font-bold">{tx.interestRate ? `${tx.interestRate}%` : '-'}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Building2 className="size-3" /> Conta de Origem</p>
                                <p className="text-lg font-bold text-primary uppercase">{account?.name || "Dinheiro"}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1"><Calendar className="size-3" /> Próx. Parcela</p>
                                <p className="text-lg font-bold">{nextInstallment ? new Date(nextInstallment.transactionDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : 'Concluído'}</p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-muted/20 p-4 rounded-lg border border-dashed">
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase">Método de Pagamento</p>
                                <p className="text-sm font-semibold">{tx.paymentMethod} {tx.paymentDetail ? `(${tx.paymentDetail})` : ''}</p>
                              </div>
                              <div className="space-y-1">
                                <p className="text-[10px] font-bold text-muted-foreground uppercase">Destinatário / Favorecido</p>
                                <p className="text-sm font-semibold">{tx.recipientName || "Não informado"}</p>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="flex justify-between items-end">
                                <p className="text-xs font-bold text-primary">Progresso</p>
                                <p className="text-xs font-medium text-muted-foreground">{paidCount}/{totalCount} pagas</p>
                              </div>
                              <Progress value={progressValue} className="h-2 bg-muted border" />
                            </div>
                            <div className="border rounded-xl bg-background shadow-inner overflow-hidden">
                              <Table>
                                <TableHeader className="bg-muted/20">
                                  <TableRow className="hover:bg-transparent border-0">
                                    <TableHead className="w-12 text-center text-[10px] font-bold uppercase">#</TableHead>
                                    <TableHead className="text-[10px] font-bold uppercase">Venc.</TableHead>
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
                                          <Badge className={inst.type === 'income' ? 'bg-emerald-500' : 'bg-orange-500'}>{inst.type === 'income' ? 'Recebido' : 'Pago'}</Badge>
                                        ) : (
                                          <Badge variant="secondary" className={inst.type === 'income' ? 'text-sky-600' : 'text-rose-600'}>Pendente</Badge>
                                        )}
                                      </TableCell>
                                      <TableCell className="text-right pr-6">
                                        <div className="flex justify-end gap-2">
                                          {inst.status !== 'cleared' && (
                                            <Button size="sm" variant="ghost" className="h-8 text-[10px] font-bold text-primary uppercase" onClick={() => handleClearTransaction(inst)}>Efetivar</Button>
                                          )}
                                          <Button variant="ghost" size="icon" className="size-7 text-rose-600" onClick={() => handleDelete(inst.id, false)}>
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
              })}
            </TableBody>
          </Table>
          {filteredTx.length === 0 && !loadingTx && (
            <div className="py-20 text-center text-muted-foreground">
              <Clock className="size-10 mx-auto mb-3 opacity-20" />
              <p>Nenhuma movimentação encontrada com os filtros aplicados.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          {editingTransaction ? (
            <form onSubmit={handleUpdateMovement}>
              <DialogHeader>
                <DialogTitle>Editar Lançamento</DialogTitle>
                <DialogDescription>Altere os dados da movimentação.</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label>Descrição</Label>
                  <Input name="description" defaultValue={editingTransaction.description} required />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="grid gap-2">
                    <Label>Valor (R$)</Label>
                    <Input name="amount" type="number" step="0.01" defaultValue={editingTransaction.amount} required />
                  </div>
                  <div className="grid gap-2">
                    <Label>Taxa Juros (%)</Label>
                    <Input name="interestRate" type="number" step="0.01" defaultValue={editingTransaction.interestRate} />
                  </div>
                  <div className="grid gap-2">
                    <Label>Data</Label>
                    <Input name="date" type="date" defaultValue={editingTransaction.transactionDate} required />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Método de Pagamento</Label>
                    <Select name="paymentMethod" defaultValue={editingTransaction.paymentMethod || "DINHEIRO"} onValueChange={setPaymentMethod}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                        <SelectItem value="PIX">PIX</SelectItem>
                        <SelectItem value="CARTÃO">Cartão</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(paymentMethod === "PIX" || paymentMethod === "CARTÃO") && (
                    <div className="grid gap-2">
                      <Label>{paymentMethod === "PIX" ? "Chave PIX" : "Número do Cartão"}</Label>
                      <Input name="paymentDetail" defaultValue={editingTransaction.paymentDetail} placeholder={paymentMethod === "PIX" ? "CPF, E-mail, Celular..." : "Final do cartão..."} />
                    </div>
                  )}
                </div>

                <div className="grid gap-2">
                  <Label>Nome do Destinatário / Favorecido</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                    <Input name="recipientName" className="pl-10" defaultValue={editingTransaction.recipientName} placeholder="Opcional" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Conta</Label>
                    <Select name="accountId" defaultValue={editingTransaction.accountId} required>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {accounts?.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label>Categoria</Label>
                    <Select name="categoryId" defaultValue={editingTransaction.categoryId} required>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {categories?.filter(c => c.type === editingTransaction.type).map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={isSubmitting}>Salvar Alterações</Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="h-40 flex items-center justify-center"><Loader2 className="size-8 animate-spin text-primary" /></div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
