
"use client"

import { useState } from "react"
import { Calculator as CalculatorIcon, Delete, Equal } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

export function CalculatorDialog() {
  const [display, setDisplay] = useState("0")
  const [equation, setEquation] = useState("")

  const handleDigit = (digit: string) => {
    setDisplay((prev) => (prev === "0" ? digit : prev + digit))
  }

  const handleOperator = (op: string) => {
    setEquation(display + " " + op + " ")
    setDisplay("0")
  }

  const calculate = () => {
    try {
      const fullEquation = equation + display
      // Basic arithmetic evaluation using Function constructor (safe for simple math)
      const result = Function(`'use strict'; return (${fullEquation})`)()
      setDisplay(String(Number(result.toFixed(2))))
      setEquation("")
    } catch (e) {
      setDisplay("Erro")
    }
  }

  const clear = () => {
    setDisplay("0")
    setEquation("")
  }

  const backspace = () => {
    setDisplay((prev) => (prev.length > 1 ? prev.slice(0, -1) : "0"))
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="size-9 rounded-full hover:bg-primary/10 transition-colors">
          <CalculatorIcon className="size-5 text-primary" />
          <span className="sr-only">Calculadora</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[320px] p-4 gap-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-primary">
            <CalculatorIcon className="size-5" /> Calculadora
          </DialogTitle>
        </DialogHeader>
        <div className="bg-muted/50 p-4 rounded-xl border-2 text-right">
          <div className="text-[10px] text-muted-foreground h-4 mb-1 font-mono">{equation}</div>
          <div className="text-2xl font-bold truncate font-mono">{display}</div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <Button variant="outline" onClick={clear} className="bg-rose-50 text-rose-600 hover:bg-rose-100 border-rose-200 font-bold">C</Button>
          <Button variant="outline" onClick={backspace} className="hover:bg-muted"><Delete className="size-4" /></Button>
          <Button variant="outline" onClick={() => handleOperator("/")} className="font-bold">/</Button>
          <Button variant="outline" onClick={() => handleOperator("*")} className="font-bold">*</Button>
          
          {[7, 8, 9].map((n) => (
            <Button key={n} variant="secondary" onClick={() => handleDigit(String(n))} className="font-semibold">{n}</Button>
          ))}
          <Button variant="outline" onClick={() => handleOperator("-")} className="font-bold">-</Button>
          
          {[4, 5, 6].map((n) => (
            <Button key={n} variant="secondary" onClick={() => handleDigit(String(n))} className="font-semibold">{n}</Button>
          ))}
          <Button variant="outline" onClick={() => handleOperator("+")} className="font-bold">+</Button>
          
          {[1, 2, 3].map((n) => (
            <Button key={n} variant="secondary" onClick={() => handleDigit(String(n))} className="font-semibold">{n}</Button>
          ))}
          <Button variant="default" className="row-span-2 bg-primary shadow-lg" onClick={calculate}>
            <Equal className="size-6" />
          </Button>
          
          <Button variant="secondary" className="col-span-2 font-semibold" onClick={() => handleDigit("0")}>0</Button>
          <Button variant="secondary" className="font-bold" onClick={() => handleDigit(".")}>.</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
