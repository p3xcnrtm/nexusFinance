import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { MessageSquare, Send, HelpCircle, FileText, ChevronDown, ChevronUp, Plus, Clock, CheckCircle, AlertCircle, User } from 'lucide-react';

const FAQItem = ({ question, answer }: any) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border-b border-white/5 last:border-0">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full py-4 flex items-center justify-between text-left hover:bg-white/5 transition-colors px-4 rounded-lg"
      >
        <span className="font-medium text-white">{question}</span>
        {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      <motion.div 
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
        className="overflow-hidden"
      >
        <p className="p-4 text-sm text-blue-200 leading-relaxed">
          {answer}
        </p>
      </motion.div>
    </div>
  );
};

export default function Support() {
  const [activeTab, setActiveTab] = useState('faq');
  const [tickets, setTickets] = useState<any[]>([]);
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketMessage, setNewTicketMessage] = useState('');
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (activeTab === 'tickets') {
      fetchTickets();
    }
  }, [activeTab]);

  useEffect(() => {
    if (selectedTicket) {
      fetchMessages(selectedTicket.id);
    }
  }, [selectedTicket]);

  const fetchTickets = async () => {
    try {
      const res = await fetch('/api/user/tickets');
      if (res.ok) {
        const data = await res.json();
        setTickets(data);
      }
    } catch (err) {
      console.error('Failed to fetch tickets:', err);
    }
  };

  const fetchMessages = async (ticketId: string) => {
    try {
      const res = await fetch(`/api/user/tickets/${ticketId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data);
      }
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    try {
      const res = await fetch('/api/user/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: newTicketSubject, message: newTicketMessage })
      });

      if (res.ok) {
        setIsNewTicketOpen(false);
        setNewTicketSubject('');
        setNewTicketMessage('');
        fetchTickets();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to create ticket');
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim() || !selectedTicket) return;

    try {
      const res = await fetch(`/api/user/tickets/${selectedTicket.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply })
      });

      if (res.ok) {
        setReply('');
        fetchMessages(selectedTicket.id);
        fetchTickets(); // Refresh ticket list to update status if needed
      }
    } catch (err) {
      console.error('Failed to send reply:', err);
    }
  };

  return (
    <div className="flex flex-col space-y-8 md:h-[calc(100vh-8rem)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl text-white sm:text-3xl">Support</h1>
          <p className="mt-1 text-sm text-slate-400">Read common answers or open a ticket on your account.</p>
        </div>
        <div className="grid grid-cols-2 bg-nexus-navy border border-white/10 rounded-lg p-1 sm:flex">
          <button 
            onClick={() => { setActiveTab('faq'); setSelectedTicket(null); setIsNewTicketOpen(false); }}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'faq' ? 'bg-nexus-gold text-nexus-dark shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            FAQ & Docs
          </button>
          <button 
            onClick={() => setActiveTab('tickets')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'tickets' ? 'bg-nexus-gold text-nexus-dark shadow-lg' : 'text-slate-400 hover:text-white'}`}
          >
            My Tickets
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400">
          {error}
        </div>
      )}

      {activeTab === 'faq' && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid gap-8 lg:grid-cols-3 lg:overflow-hidden"
        >
          <div className="space-y-8 lg:col-span-2 lg:overflow-y-auto lg:pr-4">
            <div className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 rounded-xl p-6">
              <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-nexus-gold" /> Frequently Asked Questions
              </h3>
              <div className="space-y-2">
                <FAQItem 
                  question="How long do deposits take to process?" 
                  answer="Crypto deposits are credited automatically after 3 network confirmations. This typically takes 10-30 minutes depending on network congestion. Bank transfers may take 1-3 business days." 
                />
                <FAQItem 
                  question="What is the minimum withdrawal amount?" 
                  answer="The minimum withdrawal amount is $50 equivalent in any supported cryptocurrency. A 10% fee is taken from the requested amount, and the remainder is what is sent after approval. There are no maximum limits for verified accounts." 
                />
                <FAQItem 
                  question="Are my funds secure?" 
                  answer="Yes, NexusEdge uses institutional-grade custody solutions with multi-signature wallets and cold storage. We also maintain an insurance fund to protect client assets." 
                />
                <FAQItem 
                  question="How does the referral program work?" 
                  answer="You earn a 5% commission on all deposits made by users who register using your unique referral link. Commissions are credited instantly to your account balance." 
                />
                <FAQItem 
                  question="Can I cancel an active investment plan?" 
                  answer="Investment plans are locked for the duration of the term to ensure strategy execution. However, in emergency situations, early withdrawal may be possible with a penalty fee. Contact support for assistance." 
                />
              </div>
            </div>

            <div className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 rounded-xl p-6">
              <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <FileText className="w-5 h-5 text-nexus-gold" /> Documentation
              </h3>
              <div className="grid md:grid-cols-2 gap-4">
                <a href="#" className="p-4 bg-nexus-dark border border-white/10 rounded-lg hover:border-nexus-gold/50 transition-colors group">
                  <h4 className="font-bold text-white mb-1 group-hover:text-nexus-gold transition-colors">User Guide</h4>
                  <p className="text-xs text-slate-400">Comprehensive guide to platform features.</p>
                </a>
                <a href="#" className="p-4 bg-nexus-dark border border-white/10 rounded-lg hover:border-nexus-gold/50 transition-colors group">
                  <h4 className="font-bold text-white mb-1 group-hover:text-nexus-gold transition-colors">API Documentation</h4>
                  <p className="text-xs text-slate-400">For developers and institutional partners.</p>
                </a>
              </div>
            </div>
          </div>

          <div className="bg-nexus-navy/50 backdrop-blur-md border border-white/5 rounded-xl p-6 h-fit">
            <h3 className="text-xl font-bold text-white mb-4">Need more help?</h3>
            <p className="text-sm text-blue-200 mb-6">Our support team is available 24/7 to assist you with any issues.</p>
            <button 
              onClick={() => { setActiveTab('tickets'); setIsNewTicketOpen(true); }}
              className="w-full py-3 bg-nexus-gold text-nexus-dark font-bold rounded-lg hover:bg-white transition-colors flex items-center justify-center gap-2"
            >
              <MessageSquare className="w-4 h-4" /> Open Support Ticket
            </button>
          </div>
        </motion.div>
      )}

      {activeTab === 'tickets' && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-1 flex-col gap-4 overflow-hidden md:flex-row md:gap-6"
        >
          {/* Ticket List */}
          <div className="flex max-h-80 w-full flex-col overflow-hidden rounded-xl border border-white/5 bg-nexus-navy/50 backdrop-blur-md md:max-h-none md:w-1/3">
            <div className="p-4 border-b border-white/10 bg-nexus-dark/50 flex justify-between items-center">
              <h2 className="text-lg font-bold text-white">My Tickets</h2>
              <button 
                onClick={() => { setIsNewTicketOpen(true); setSelectedTicket(null); }}
                className="p-2 bg-nexus-gold/10 text-nexus-gold rounded-lg hover:bg-nexus-gold/20 transition-colors"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {tickets.length === 0 ? (
                <div className="p-4 text-center text-slate-500 text-sm">No tickets found.</div>
              ) : tickets.map((ticket) => (
                <div 
                  key={ticket.id}
                  onClick={() => { setSelectedTicket(ticket); setIsNewTicketOpen(false); }}
                  className={`p-4 border-b border-white/5 cursor-pointer transition-colors hover:bg-white/5 group ${selectedTicket?.id === ticket.id ? 'bg-white/10 border-l-4 border-l-nexus-gold' : ''}`}
                >
                  <div className="flex justify-between items-start mb-1">
                    <h4 className="font-bold text-white text-sm truncate group-hover:text-nexus-gold transition-colors">{ticket.subject}</h4>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                      ticket.status === 'Open' ? 'bg-red-500/20 text-red-400' :
                      ticket.status === 'Resolved' ? 'bg-emerald-500/20 text-emerald-400' :
                      'bg-yellow-500/20 text-yellow-400'
                    }`}>{ticket.status}</span>
                  </div>
                  <div className="flex justify-between items-center text-[10px] text-slate-500 mt-2">
                    <span>{ticket.id}</span>
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(ticket.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Ticket Content / New Ticket Form */}
          <div className="flex-1 bg-nexus-navy/50 backdrop-blur-md border border-white/5 rounded-xl overflow-hidden flex flex-col">
            {isNewTicketOpen ? (
              <div className="p-8">
                <h2 className="text-2xl font-bold text-white mb-6">Open New Ticket</h2>
                <form onSubmit={handleCreateTicket} className="space-y-6 max-w-2xl">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">Subject</label>
                    <input 
                      type="text" 
                      value={newTicketSubject}
                      onChange={(e) => setNewTicketSubject(e.target.value)}
                      className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors"
                      placeholder="Briefly describe your issue"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-slate-500 mb-2">Message</label>
                    <textarea 
                      value={newTicketMessage}
                      onChange={(e) => setNewTicketMessage(e.target.value)}
                      rows={6}
                      className="w-full bg-nexus-dark border border-white/10 rounded-lg p-3 text-white focus:border-nexus-gold outline-none transition-colors"
                      placeholder="Provide detailed information about your request..."
                      required
                    ></textarea>
                  </div>
                  <div className="flex gap-4">
                    <button 
                      type="button"
                      onClick={() => setIsNewTicketOpen(false)}
                      className="px-6 py-3 bg-white/5 text-slate-300 font-bold rounded-lg hover:bg-white/10 transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      className="px-6 py-3 bg-nexus-gold text-nexus-dark font-bold rounded-lg hover:bg-white transition-colors flex items-center gap-2"
                    >
                      <Send className="w-4 h-4" /> Submit Ticket
                    </button>
                  </div>
                </form>
              </div>
            ) : selectedTicket ? (
              <>
                <div className="p-6 border-b border-white/10 bg-nexus-dark/50 flex justify-between items-center">
                  <div>
                    <h2 className="text-xl font-bold text-white mb-1">{selectedTicket.subject}</h2>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="bg-white/10 px-2 py-0.5 rounded text-white">{selectedTicket.id}</span>
                      <span>•</span>
                      <span>{new Date(selectedTicket.createdAt).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-6 overflow-y-auto space-y-6">
                  {messages.map((msg: any) => (
                    <div key={msg.id} className={`flex gap-4 ${msg.senderRole === 'admin' ? 'flex-row-reverse' : ''}`}>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${msg.senderRole === 'admin' ? 'bg-red-600' : 'bg-slate-700'}`}>
                        {msg.senderRole === 'admin' ? <span className="text-white font-bold text-xs">A</span> : <User className="w-4 h-4 text-slate-300" />}
                      </div>
                      <div className={`border p-4 rounded-lg max-w-lg ${
                        msg.senderRole === 'admin' 
                          ? 'bg-red-500/10 border-red-500/20 rounded-tr-none' 
                          : 'bg-nexus-dark border-white/10 rounded-tl-none'
                      }`}>
                        <p className={`text-sm leading-relaxed ${msg.senderRole === 'admin' ? 'text-white' : 'text-slate-300'}`}>
                          {msg.message}
                        </p>
                        <p className={`text-[10px] mt-2 ${msg.senderRole === 'admin' ? 'text-red-300/50 text-right' : 'text-slate-500 text-right'}`}>
                          {new Date(msg.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {selectedTicket.status !== 'Resolved' && (
                  <div className="p-4 bg-nexus-dark/50 border-t border-white/10">
                    <form onSubmit={handleReply} className="relative">
                      <input 
                        type="text" 
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        placeholder="Type your reply..." 
                        className="w-full bg-nexus-navy border border-white/10 rounded-lg pl-4 pr-12 py-3 text-white focus:border-nexus-gold outline-none transition-colors"
                      />
                      <button 
                        type="submit" 
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-nexus-gold text-nexus-dark rounded-md hover:bg-white transition-colors"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}
                {selectedTicket.status === 'Resolved' && (
                  <div className="p-4 bg-emerald-500/10 border-t border-emerald-500/20 text-center text-emerald-400 text-sm">
                    This ticket has been resolved and closed.
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8 text-center">
                <MessageSquare className="w-16 h-16 mb-4 opacity-20" />
                <h3 className="text-xl font-bold text-white mb-2">Select a ticket to view</h3>
                <p className="max-w-md">Choose a ticket from the list on the left to view conversation history or reply. Click the + button to create a new support request.</p>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
