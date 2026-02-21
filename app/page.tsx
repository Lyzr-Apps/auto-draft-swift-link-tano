'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { VscSend, VscNewFile, VscCode, VscCopy } from 'react-icons/vsc'
import { HiOutlineDownload, HiOutlineMenu, HiOutlineX, HiOutlineSearch, HiOutlineChevronDown, HiOutlineChevronRight } from 'react-icons/hi'
import { RiBuilding2Line, RiStackLine, RiRulerLine, RiFileList3Line } from 'react-icons/ri'
import { BiLayer } from 'react-icons/bi'
import { AiOutlineHistory } from 'react-icons/ai'
import { BsGrid3X3 } from 'react-icons/bs'
import { FiClock } from 'react-icons/fi'

// ─── Constants ───────────────────────────────────────────────────────────────

const AGENT_ID = '6999579a7929f75fa2684e13'

const COMMAND_SUGGESTIONS = [
  'Draw a simply supported beam, 12m span',
  'Create a 4x6 column grid at 5m spacing',
  'Foundation plan for 3-story building',
  'Steel truss, Warren type, 15m span',
]

const WELCOME_COMMANDS = [
  { label: 'Steel Beam', desc: 'Draw a W14x30 beam, 8m span with pin supports' },
  { label: 'Column Grid', desc: 'Create a 4x4 column grid at 6m spacing' },
  { label: 'Foundation Plan', desc: 'Foundation plan, 10m x 8m, strip footing' },
  { label: 'Warren Truss', desc: 'Warren truss, 20m span, 2m depth' },
]

const COMMAND_REFERENCE: Record<string, string[]> = {
  'Foundations': [
    'Strip footing, 12m x 0.6m, depth 1.2m',
    'Isolated pad footing, 2m x 2m, 0.5m deep',
    'Mat foundation, 20m x 15m, 0.8m thick',
    'Pile cap for 4 piles, 600mm dia',
  ],
  'Beams': [
    'Simply supported beam W14x30, 8m span',
    'Cantilever beam, 3m overhang, UB 305x165',
    'Continuous beam, 3 spans at 6m each',
    'Prestressed concrete beam, 12m span',
  ],
  'Columns': [
    'Steel column W10x49, 4m height',
    'RC column 400x400mm, 3.5m height',
    'Composite column, concrete-filled steel tube',
    'Column grid 4x6 at 7.5m spacing',
  ],
  'Slabs': [
    'One-way slab, 5m span, 150mm thick',
    'Two-way slab, 6m x 8m, 200mm thick',
    'Flat slab with drop panels, 8m grid',
    'Ribbed slab, 10m span, 300mm depth',
  ],
  'Trusses': [
    'Pratt truss, 24m span, 3m depth',
    'Warren truss, 18m span, 2.5m depth',
    'Howe truss, 15m span, 2m depth',
    'Fink roof truss, 12m span, 30deg pitch',
  ],
  'Site Plans': [
    'Site plan with building footprint 30m x 20m',
    'Parking layout, 50 spaces, 90-degree',
    'Retaining wall, 4m height, cantilever type',
    'Drainage plan with manholes and pipe runs',
  ],
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface LayerInfo {
  layer_name: string
  color: string
  linetype: string
  purpose: string
}

interface DrawingResponse {
  specification_summary?: string
  layer_breakdown?: LayerInfo[]
  drawing_notes?: string
  element_count?: number
  units?: string
  drawing_title?: string
}

interface ArtifactFile {
  file_url: string
  name?: string
  format_type?: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  data?: DrawingResponse
  files?: ArtifactFile[]
  timestamp: Date
  error?: string
}

interface DrawingHistoryItem {
  id: string
  title: string
  timestamp: Date
  elementCount: number
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

function safeParseJSON(data: any): any {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch {
      return data
    }
  }
  return data
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function truncate(str: string, len: number): string {
  if (!str) return ''
  return str.length > len ? str.substring(0, len) + '...' : str
}

// ─── Markdown Renderer ──────────────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1 text-foreground">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1 text-foreground">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2 text-foreground">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm text-muted-foreground">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm text-muted-foreground">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm text-muted-foreground">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ─── ErrorBoundary ───────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-none text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Inline Sub-Components ───────────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div className="flex items-start gap-3 max-w-3xl">
      <div className="w-8 h-8 bg-secondary flex items-center justify-center flex-shrink-0">
        <RiBuilding2Line className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 bg-card border border-border p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <div className="w-3 h-3 border-2 border-muted-foreground border-t-transparent animate-spin" style={{ borderRadius: '50%' }} />
          <span>Generating drawing specifications...</span>
        </div>
        <Skeleton className="h-5 w-3/4 rounded-none" />
        <Skeleton className="h-4 w-full rounded-none" />
        <Skeleton className="h-4 w-5/6 rounded-none" />
        <div className="flex gap-2 pt-2">
          <Skeleton className="h-8 w-24 rounded-none" />
          <Skeleton className="h-8 w-20 rounded-none" />
        </div>
      </div>
    </div>
  )
}

function LayerTable({ layers }: { layers: LayerInfo[] }) {
  const [expanded, setExpanded] = useState(false)

  if (!Array.isArray(layers) || layers.length === 0) return null

  return (
    <div className="border border-border">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary/50 transition-colors"
      >
        {expanded ? (
          <HiOutlineChevronDown className="w-4 h-4 text-muted-foreground" />
        ) : (
          <HiOutlineChevronRight className="w-4 h-4 text-muted-foreground" />
        )}
        <BiLayer className="w-4 h-4 text-muted-foreground" />
        <span>Layer Breakdown</span>
        <Badge variant="secondary" className="ml-auto rounded-none text-xs">
          {layers.length} layers
        </Badge>
      </button>
      {expanded && (
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs text-muted-foreground font-medium h-8">Layer Name</TableHead>
              <TableHead className="text-xs text-muted-foreground font-medium h-8">Color</TableHead>
              <TableHead className="text-xs text-muted-foreground font-medium h-8">Linetype</TableHead>
              <TableHead className="text-xs text-muted-foreground font-medium h-8">Purpose</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {layers.map((layer, idx) => (
              <TableRow key={idx} className="border-border hover:bg-secondary/30">
                <TableCell className="py-1.5 text-xs font-mono text-foreground">{layer?.layer_name ?? ''}</TableCell>
                <TableCell className="py-1.5 text-xs text-muted-foreground">{layer?.color ?? ''}</TableCell>
                <TableCell className="py-1.5 text-xs font-mono text-muted-foreground">{layer?.linetype ?? ''}</TableCell>
                <TableCell className="py-1.5 text-xs text-muted-foreground">{layer?.purpose ?? ''}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

function RawResponseBlock({ data }: { data: any }) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  const jsonString = React.useMemo(() => {
    try {
      return JSON.stringify(data, null, 2)
    } catch {
      return String(data)
    }
  }, [data])

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(jsonString).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [jsonString])

  return (
    <div className="border border-border">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary/50 transition-colors"
      >
        {expanded ? (
          <HiOutlineChevronDown className="w-4 h-4 text-muted-foreground" />
        ) : (
          <HiOutlineChevronRight className="w-4 h-4 text-muted-foreground" />
        )}
        <VscCode className="w-4 h-4 text-muted-foreground" />
        <span>Raw Response</span>
      </button>
      {expanded && (
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="absolute top-2 right-2 h-7 px-2 text-xs rounded-none"
          >
            <VscCopy className="w-3 h-3 mr-1" />
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <pre className="p-3 text-xs font-mono text-muted-foreground overflow-x-auto max-h-64 overflow-y-auto bg-background/50">
            {jsonString}
          </pre>
        </div>
      )}
    </div>
  )
}

function AgentMessageCard({
  msg,
  onDownload,
}: {
  msg: ChatMessage
  onDownload: (url: string, name: string) => void
}) {
  const data = msg.data
  const files = Array.isArray(msg.files) ? msg.files : []
  const layers = Array.isArray(data?.layer_breakdown) ? data.layer_breakdown : []

  return (
    <div className="flex items-start gap-3 max-w-3xl">
      <div className="w-8 h-8 bg-secondary flex items-center justify-center flex-shrink-0">
        <RiBuilding2Line className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="flex-1 bg-card border border-border space-y-0">
        {/* Header with title */}
        <div className="px-4 pt-4 pb-2">
          <h3 className="text-base font-bold text-foreground mb-1">
            {data?.drawing_title ?? 'Drawing Response'}
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {data?.element_count != null && (
              <Badge variant="secondary" className="rounded-none text-xs gap-1">
                <BsGrid3X3 className="w-3 h-3" />
                {data.element_count} elements
              </Badge>
            )}
            {data?.units && (
              <Badge variant="secondary" className="rounded-none text-xs gap-1">
                <RiRulerLine className="w-3 h-3" />
                {data.units}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground ml-auto">
              <FiClock className="w-3 h-3 inline mr-1" />
              {formatTime(msg.timestamp)}
            </span>
          </div>
        </div>

        <Separator />

        {/* Specification summary */}
        {data?.specification_summary && (
          <div className="px-4 py-3">
            <div className="flex items-center gap-2 mb-2">
              <RiFileList3Line className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Specification Summary</span>
            </div>
            <div className="text-sm text-foreground leading-relaxed">
              {renderMarkdown(data.specification_summary)}
            </div>
          </div>
        )}

        {/* Layer breakdown */}
        {layers.length > 0 && (
          <div className="px-4 pb-3">
            <LayerTable layers={layers} />
          </div>
        )}

        {/* Drawing notes */}
        {data?.drawing_notes && (
          <div className="px-4 pb-3">
            <div className="flex items-center gap-2 mb-2">
              <RiStackLine className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Drawing Notes</span>
            </div>
            <div className="text-sm text-muted-foreground bg-secondary/30 border border-border p-3">
              {renderMarkdown(data.drawing_notes)}
            </div>
          </div>
        )}

        {/* Download button */}
        {files.length > 0 && (
          <div className="px-4 pb-3">
            <div className="flex flex-wrap gap-2">
              {files.map((file, idx) => (
                <Button
                  key={idx}
                  variant="default"
                  className="rounded-none gap-2 font-medium"
                  onClick={() => onDownload(file.file_url, file.name ?? `drawing_${idx}.dxf`)}
                >
                  <HiOutlineDownload className="w-4 h-4" />
                  Download {file.format_type ? `.${file.format_type.toUpperCase()}` : '.DXF'}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Raw response */}
        {data && (
          <div className="px-4 pb-3">
            <RawResponseBlock data={data} />
          </div>
        )}

        {/* Error state */}
        {msg.error && (
          <div className="px-4 pb-3">
            <div className="bg-destructive/10 border border-destructive/30 p-3 text-sm text-destructive">
              {msg.error}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function UserMessageBubble({ msg }: { msg: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-xl">
        <div className="bg-secondary border border-border px-4 py-3">
          <p className="text-sm text-foreground">{msg.content}</p>
        </div>
        <div className="text-right mt-1">
          <span className="text-xs text-muted-foreground">
            <FiClock className="w-3 h-3 inline mr-1" />
            {formatTime(msg.timestamp)}
          </span>
        </div>
      </div>
    </div>
  )
}

function WelcomeState({ onCommandClick }: { onCommandClick: (cmd: string) => void }) {
  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="text-center max-w-lg">
        <div className="w-16 h-16 bg-secondary border border-border flex items-center justify-center mx-auto mb-6">
          <RiBuilding2Line className="w-8 h-8 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-bold text-foreground mb-2">AutoCAD Drafting Agent</h2>
        <p className="text-sm text-muted-foreground mb-8 leading-relaxed">
          Describe any civil or structural element to get started. The agent generates AutoCAD-compatible DXF files with proper layers, dimensions, and engineering standards.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WELCOME_COMMANDS.map((cmd, idx) => (
            <button
              key={idx}
              onClick={() => onCommandClick(cmd.desc)}
              className="text-left bg-card border border-border p-4 hover:border-ring hover:bg-secondary/50 transition-colors group"
            >
              <div className="flex items-center gap-2 mb-1">
                <BsGrid3X3 className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                <span className="text-xs font-medium text-foreground">{cmd.label}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{cmd.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function CommandReferenceOverlay({
  open,
  onClose,
  onCopyToChat,
}: {
  open: boolean
  onClose: () => void
  onCopyToChat: (cmd: string) => void
}) {
  const [search, setSearch] = useState('')
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)

  if (!open) return null

  const filteredCategories = Object.entries(COMMAND_REFERENCE).filter(([category, commands]) => {
    if (!search.trim()) return true
    const searchLower = search.toLowerCase()
    return (
      category.toLowerCase().includes(searchLower) ||
      commands.some((c) => c.toLowerCase().includes(searchLower))
    )
  })

  return (
    <div className="fixed inset-0 z-50 bg-background/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[85vh] bg-card border border-border flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="text-base font-bold text-foreground">Command Reference</h2>
          <Button variant="ghost" size="sm" onClick={onClose} className="rounded-none h-8 w-8 p-0">
            <HiOutlineX className="w-5 h-5" />
          </Button>
        </div>

        {/* Search */}
        <div className="px-4 py-3 border-b border-border">
          <div className="relative">
            <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search commands..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 rounded-none text-sm h-9"
            />
          </div>
        </div>

        {/* Categories */}
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-2">
            {filteredCategories.map(([category, commands]) => {
              const isExpanded = expandedCategory === category
              const filteredCommands = search.trim()
                ? commands.filter((c) => c.toLowerCase().includes(search.toLowerCase()))
                : commands

              return (
                <div key={category} className="border border-border">
                  <button
                    onClick={() => setExpandedCategory(isExpanded ? null : category)}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-foreground hover:bg-secondary/50 transition-colors"
                  >
                    {isExpanded ? (
                      <HiOutlineChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <HiOutlineChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span>{category}</span>
                    <Badge variant="secondary" className="ml-auto rounded-none text-xs">
                      {filteredCommands.length}
                    </Badge>
                  </button>
                  {isExpanded && (
                    <div className="border-t border-border">
                      {filteredCommands.map((cmd, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-3 py-2 hover:bg-secondary/30 transition-colors border-b border-border last:border-b-0"
                        >
                          <span className="text-xs text-muted-foreground flex-1 mr-3">{cmd}</span>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              onCopyToChat(cmd)
                              onClose()
                            }}
                            className="rounded-none h-7 px-2 text-xs flex-shrink-0"
                          >
                            <VscCopy className="w-3 h-3 mr-1" />
                            Use
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}

function SidebarContent({
  history,
  onNewDrawing,
  onSelectDrawing,
  activeDrawingId,
}: {
  history: DrawingHistoryItem[]
  onNewDrawing: () => void
  onSelectDrawing: (id: string) => void
  activeDrawingId: string | null
}) {
  const [cmdRefExpanded, setCmdRefExpanded] = useState(false)

  return (
    <div className="flex flex-col h-full">
      {/* New Drawing button */}
      <div className="p-3 border-b border-border">
        <Button
          variant="default"
          className="w-full rounded-none gap-2 text-sm font-medium h-9"
          onClick={onNewDrawing}
        >
          <VscNewFile className="w-4 h-4" />
          New Drawing
        </Button>
      </div>

      {/* Drawing history */}
      <div className="flex-1 overflow-hidden">
        <div className="px-3 py-2 flex items-center gap-2">
          <AiOutlineHistory className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">History</span>
        </div>
        <ScrollArea className="h-[calc(100%-32px)]">
          <div className="px-2 pb-2 space-y-0.5">
            {history.length === 0 && (
              <p className="text-xs text-muted-foreground px-2 py-4 text-center">No drawings yet</p>
            )}
            {history.map((item) => (
              <button
                key={item.id}
                onClick={() => onSelectDrawing(item.id)}
                className={cn(
                  'w-full text-left px-3 py-2 transition-colors',
                  activeDrawingId === item.id
                    ? 'bg-secondary border border-border'
                    : 'hover:bg-secondary/50'
                )}
              >
                <p className="text-xs font-medium text-foreground truncate">{truncate(item.title, 28)}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] text-muted-foreground">
                    <FiClock className="w-2.5 h-2.5 inline mr-0.5" />
                    {formatTime(item.timestamp)}
                  </span>
                  {item.elementCount > 0 && (
                    <Badge variant="secondary" className="rounded-none text-[10px] px-1.5 py-0">
                      {item.elementCount}
                    </Badge>
                  )}
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Command reference quick list */}
      <div className="border-t border-border">
        <button
          onClick={() => setCmdRefExpanded(!cmdRefExpanded)}
          className="w-full flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          {cmdRefExpanded ? (
            <HiOutlineChevronDown className="w-3.5 h-3.5" />
          ) : (
            <HiOutlineChevronRight className="w-3.5 h-3.5" />
          )}
          <span>Quick Commands</span>
        </button>
        {cmdRefExpanded && (
          <div className="px-3 pb-3 space-y-1 max-h-40 overflow-y-auto">
            {Object.keys(COMMAND_REFERENCE).map((cat) => (
              <p key={cat} className="text-[10px] text-muted-foreground py-0.5 px-1">{cat}</p>
            ))}
          </div>
        )}
      </div>

      {/* Agent info */}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500" />
          <span className="text-[10px] text-muted-foreground">Civil Drafting Agent</span>
        </div>
        <p className="text-[10px] text-muted-foreground mt-1 truncate">ID: {AGENT_ID}</p>
      </div>
    </div>
  )
}

// ─── Main Page Component ─────────────────────────────────────────────────────

export default function Page() {
  // ── Identity ───────────────────────────────────────
  const [userId, setUserId] = useState('')
  const [sessionId, setSessionId] = useState('')

  // ── Chat ───────────────────────────────────────────
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // ── UI state ───────────────────────────────────────
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [cmdRefOpen, setCmdRefOpen] = useState(false)
  const [sampleData, setSampleData] = useState(false)

  // ── Drawing history ────────────────────────────────
  const [drawingHistory, setDrawingHistory] = useState<DrawingHistoryItem[]>([])
  const [activeDrawingId, setActiveDrawingId] = useState<string | null>(null)

  // ── Active agent tracking ──────────────────────────
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // ── Refs ───────────────────────────────────────────
  const chatEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // ── Init ───────────────────────────────────────────
  useEffect(() => {
    setUserId('user_' + generateId())
    setSessionId('session_' + generateId())
  }, [])

  // ── Sample data ────────────────────────────────────
  useEffect(() => {
    if (sampleData) {
      const sampleMessages: ChatMessage[] = [
        {
          id: 'sample-1',
          role: 'user',
          content: 'Draw a simply supported steel beam W310x97, 8m span',
          timestamp: new Date(),
        },
        {
          id: 'sample-2',
          role: 'agent',
          content: '',
          data: {
            specification_summary:
              'Simply supported steel beam W310x97, span 8000mm, with moment and shear diagrams. Drawn on S-BEAM layer with dimensions on S-DIMS and annotations on S-ANNO.',
            layer_breakdown: [
              { layer_name: 'S-BEAM', color: '1 (Red)', linetype: 'CONTINUOUS', purpose: 'Structural beam outlines and cross-sections' },
              { layer_name: 'S-DIMS', color: '2 (Yellow)', linetype: 'CONTINUOUS', purpose: 'Dimension lines and text' },
              { layer_name: 'S-ANNO', color: '7 (White)', linetype: 'CONTINUOUS', purpose: 'Annotations, notes, and labels' },
            ],
            drawing_notes: 'Beam designed per AISC standards. Scale 1:50. All dimensions in millimeters.',
            element_count: 24,
            units: 'metric',
            drawing_title: 'Simply Supported Steel Beam - W310x97 - 8m Span',
          },
          files: [{ file_url: '#', name: 'steel_beam_W310x97.dxf', format_type: 'dxf' }],
          timestamp: new Date(),
        },
        {
          id: 'sample-3',
          role: 'user',
          content: 'Create a 4x4 column grid at 6m spacing',
          timestamp: new Date(),
        },
        {
          id: 'sample-4',
          role: 'agent',
          content: '',
          data: {
            specification_summary:
              'Regular 4x4 column grid with 6000mm spacing in both directions. Total 16 columns with RC section 400x400mm. Grid lines labeled A-D (horizontal) and 1-4 (vertical).',
            layer_breakdown: [
              { layer_name: 'S-COLS', color: '3 (Green)', linetype: 'CONTINUOUS', purpose: 'Column outlines and sections' },
              { layer_name: 'S-GRID', color: '8 (Grey)', linetype: 'DASHDOT', purpose: 'Grid lines' },
              { layer_name: 'S-DIMS', color: '2 (Yellow)', linetype: 'CONTINUOUS', purpose: 'Dimension lines and spacing' },
              { layer_name: 'S-ANNO', color: '7 (White)', linetype: 'CONTINUOUS', purpose: 'Grid labels and annotations' },
            ],
            drawing_notes: 'Column grid per ACI 318. Grid spacing verified. All dimensions in millimeters. Scale 1:100.',
            element_count: 42,
            units: 'metric',
            drawing_title: '4x4 Column Grid - 6m Spacing - RC 400x400',
          },
          files: [{ file_url: '#', name: 'column_grid_4x4.dxf', format_type: 'dxf' }],
          timestamp: new Date(),
        },
      ]
      setMessages(sampleMessages)
      setDrawingHistory([
        { id: 'sample-2', title: 'Simply Supported Steel Beam - W310x97 - 8m Span', timestamp: new Date(), elementCount: 24 },
        { id: 'sample-4', title: '4x4 Column Grid - 6m Spacing - RC 400x400', timestamp: new Date(), elementCount: 42 },
      ])
    } else {
      setMessages([])
      setDrawingHistory([])
    }
  }, [sampleData])

  // ── Auto-scroll ────────────────────────────────────
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // ── Auto-resize textarea ──────────────────────────
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 160) + 'px'
    }
  }, [inputValue])

  // ── Download handler ───────────────────────────────
  const handleDownload = useCallback((fileUrl: string, fileName: string) => {
    const link = document.createElement('a')
    link.href = fileUrl
    link.download = fileName || 'drawing.dxf'
    link.target = '_blank'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }, [])

  // ── Send message ───────────────────────────────────
  const handleSend = useCallback(async () => {
    const trimmed = inputValue.trim()
    if (!trimmed || isLoading) return

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: trimmed,
      timestamp: new Date(),
    }

    setMessages((prev) => [...prev, userMsg])
    setInputValue('')
    setIsLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result: AIAgentResponse = await callAIAgent(trimmed, AGENT_ID, {
        user_id: userId,
        session_id: sessionId,
      })

      if (result.success) {
        let parsedResult = safeParseJSON(result?.response?.result)
        if (typeof parsedResult === 'string') {
          parsedResult = safeParseJSON(parsedResult)
        }

        const drawingData: DrawingResponse =
          typeof parsedResult === 'object' && parsedResult !== null
            ? {
                specification_summary: parsedResult?.specification_summary ?? '',
                layer_breakdown: Array.isArray(parsedResult?.layer_breakdown)
                  ? parsedResult.layer_breakdown
                  : [],
                drawing_notes: parsedResult?.drawing_notes ?? '',
                element_count: parsedResult?.element_count ?? 0,
                units: parsedResult?.units ?? '',
                drawing_title: parsedResult?.drawing_title ?? 'Untitled Drawing',
              }
            : {
                specification_summary: typeof parsedResult === 'string' ? parsedResult : '',
                drawing_title: 'Agent Response',
              }

        const artifactFiles = Array.isArray(result?.module_outputs?.artifact_files)
          ? result.module_outputs!.artifact_files
          : []

        const agentMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          content: '',
          data: drawingData,
          files: artifactFiles,
          timestamp: new Date(),
        }

        setMessages((prev) => [...prev, agentMsg])

        // Add to drawing history
        if (drawingData.drawing_title) {
          setDrawingHistory((prev) => [
            {
              id: agentMsg.id,
              title: drawingData.drawing_title ?? 'Untitled',
              timestamp: agentMsg.timestamp,
              elementCount: drawingData.element_count ?? 0,
            },
            ...prev,
          ])
        }
      } else {
        const errorMsg: ChatMessage = {
          id: generateId(),
          role: 'agent',
          content: '',
          error: result?.error ?? result?.response?.message ?? 'An error occurred while processing your request.',
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, errorMsg])
      }
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: '',
        error: err instanceof Error ? err.message : 'An unexpected error occurred.',
        timestamp: new Date(),
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [inputValue, isLoading, userId, sessionId])

  // ── New drawing ────────────────────────────────────
  const handleNewDrawing = useCallback(() => {
    setMessages([])
    setSessionId('session_' + generateId())
    setActiveDrawingId(null)
    setSampleData(false)
  }, [])

  // ── Select drawing from history ────────────────────
  const handleSelectDrawing = useCallback((id: string) => {
    setActiveDrawingId(id)
    // Scroll to the message in chat
    const el = document.getElementById(`msg-${id}`)
    el?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  // ── Command chip click ─────────────────────────────
  const handleCommandClick = useCallback((cmd: string) => {
    setInputValue(cmd)
    textareaRef.current?.focus()
  }, [])

  // ── Keyboard submit ────────────────────────────────
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSend()
      }
    },
    [handleSend]
  )

  return (
    <ErrorBoundary>
      <div className="min-h-screen h-screen bg-background text-foreground font-sans flex overflow-hidden">
        {/* ── Mobile sidebar overlay ────────────────────── */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* ── Sidebar ──────────────────────────────────── */}
        <aside
          className={cn(
            'h-full bg-[hsl(222,47%,6%)] border-r border-border flex-shrink-0 transition-all duration-200',
            'fixed z-50 md:relative',
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
            sidebarOpen ? 'w-60' : 'w-0 md:w-0 overflow-hidden'
          )}
        >
          {sidebarOpen && (
            <SidebarContent
              history={drawingHistory}
              onNewDrawing={handleNewDrawing}
              onSelectDrawing={handleSelectDrawing}
              activeDrawingId={activeDrawingId}
            />
          )}
        </aside>

        {/* ── Main Content ─────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0 h-full">
          {/* ── Header ───────────────────────────────────── */}
          <header className="h-12 flex items-center justify-between px-4 border-b border-border bg-card flex-shrink-0">
            <div className="flex items-center gap-3">
              {/* Mobile menu button */}
              <Button
                variant="ghost"
                size="sm"
                className="rounded-none h-8 w-8 p-0 md:hidden"
                onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              >
                {mobileSidebarOpen ? (
                  <HiOutlineX className="w-5 h-5" />
                ) : (
                  <HiOutlineMenu className="w-5 h-5" />
                )}
              </Button>

              {/* Desktop sidebar toggle */}
              <Button
                variant="ghost"
                size="sm"
                className="rounded-none h-8 w-8 p-0 hidden md:flex"
                onClick={() => setSidebarOpen(!sidebarOpen)}
              >
                <HiOutlineMenu className="w-4 h-4" />
              </Button>

              <div className="flex items-center gap-2">
                <RiBuilding2Line className="w-5 h-5 text-muted-foreground" />
                <h1 className="text-sm font-bold text-foreground tracking-tight">AutoCAD Drafting Agent</h1>
              </div>

              {activeAgentId && (
                <Badge variant="secondary" className="rounded-none text-[10px] gap-1">
                  <div className="w-1.5 h-1.5 bg-green-400 animate-pulse" />
                  Processing
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Sample Data Toggle */}
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Sample Data</span>
                <button
                  onClick={() => setSampleData(!sampleData)}
                  className={cn(
                    'relative w-9 h-5 transition-colors',
                    sampleData ? 'bg-[hsl(212,96%,57%)]' : 'bg-secondary'
                  )}
                >
                  <div
                    className={cn(
                      'absolute top-0.5 w-4 h-4 bg-foreground transition-transform',
                      sampleData ? 'translate-x-4' : 'translate-x-0.5'
                    )}
                  />
                </button>
              </div>

              <Separator orientation="vertical" className="h-5" />

              {/* Command Reference button */}
              <Button
                variant="ghost"
                size="sm"
                className="rounded-none h-8 gap-1.5 text-xs"
                onClick={() => setCmdRefOpen(true)}
              >
                <RiFileList3Line className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Commands</span>
              </Button>
            </div>
          </header>

          {/* ── Chat Area ────────────────────────────────── */}
          <div className="flex-1 flex flex-col min-h-0">
            {messages.length === 0 && !isLoading ? (
              <WelcomeState onCommandClick={handleCommandClick} />
            ) : (
              <ScrollArea className="flex-1">
                <div className="max-w-4xl mx-auto p-4 space-y-6 pb-4">
                  {messages.map((msg) => (
                    <div key={msg.id} id={`msg-${msg.id}`}>
                      {msg.role === 'user' ? (
                        <UserMessageBubble msg={msg} />
                      ) : msg.error && !msg.data ? (
                        <div className="flex items-start gap-3 max-w-3xl">
                          <div className="w-8 h-8 bg-secondary flex items-center justify-center flex-shrink-0">
                            <RiBuilding2Line className="w-4 h-4 text-muted-foreground" />
                          </div>
                          <div className="flex-1 bg-card border border-border p-4">
                            <div className="bg-destructive/10 border border-destructive/30 p-3 text-sm text-destructive">
                              {msg.error}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <AgentMessageCard msg={msg} onDownload={handleDownload} />
                      )}
                    </div>
                  ))}
                  {isLoading && <LoadingSkeleton />}
                  <div ref={chatEndRef} />
                </div>
              </ScrollArea>
            )}

            {/* ── Input Area ───────────────────────────────── */}
            <div className="border-t border-border bg-card flex-shrink-0">
              {/* Command suggestion chips */}
              <div className="max-w-4xl mx-auto px-4 pt-3 pb-1">
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                  {COMMAND_SUGGESTIONS.map((cmd, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleCommandClick(cmd)}
                      className="flex-shrink-0 text-[11px] text-muted-foreground bg-secondary/60 border border-border px-2.5 py-1 hover:bg-secondary hover:text-foreground transition-colors whitespace-nowrap"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>

              {/* Input bar */}
              <div className="max-w-4xl mx-auto px-4 pb-4 pt-1">
                <div className="flex items-end gap-2 bg-background border border-border">
                  <textarea
                    ref={textareaRef}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Describe your drawing command..."
                    rows={1}
                    disabled={isLoading}
                    className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground px-4 py-3 resize-none focus:outline-none disabled:opacity-50 min-h-[44px] max-h-[160px] font-sans"
                  />
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleSend}
                    disabled={!inputValue.trim() || isLoading}
                    className="rounded-none h-9 w-9 p-0 m-1 flex-shrink-0"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent animate-spin" style={{ borderRadius: '50%' }} />
                    ) : (
                      <VscSend className="w-4 h-4" />
                    )}
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
                  Press Enter to send, Shift+Enter for new line
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ── Command Reference Overlay ─────────────────── */}
        <CommandReferenceOverlay
          open={cmdRefOpen}
          onClose={() => setCmdRefOpen(false)}
          onCopyToChat={handleCommandClick}
        />
      </div>
    </ErrorBoundary>
  )
}
