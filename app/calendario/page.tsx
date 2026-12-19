'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Evento = {
  id: string;
  titulo: string;
  tipo: 'treino_campo' | 'jogo' | 'reuniao';
  competicao: string | null;
  local: string;
  data_hora: string;
  descricao: string | null;
};

type Presenca = {
  id: string;
  evento_id: string;
  atleta_id: string;
  status: 'confirmado' | 'presente' | 'ausente' | 'justificado';
  justificativa: string | null;
};

export default function CalendarioPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string>('atleta');
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [minhasPresencas, setMinhasPresencas] = useState<Record<string, Presenca>>({});
  const [contagemPresencas, setContagemPresencas] = useState<Record<string, number>>({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  // Campos do formulário para Comissão Técnica (Staff)
  const [mostrarFormStaff, setMostrarFormStaff] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState<'treino_campo' | 'jogo' | 'reuniao'>('treino_campo');
  const [competicao, setCompeticao] = useState('');
  const [local, setLocal] = useState('Toca da Coruja');
  const [dataHora, setDataHora] = useState('');
  const [descricao, setDescricao] = useState('');
  const [salvandoEvento, setSalvandoEvento] = useState(false);

  // Justificativa de ausência
  const [justificandoEventoId, setJustificandoEventoId] = useState<string | null>(null);
  const [textoJustificativa, setTextoJustificativa] = useState('');

  const isStaff = ['treinador', 'fisioterapeuta', 'admin'].includes(role);

  useEffect(() => {
    async function inicializar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data: perfil } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      if (perfil?.role) {
        setRole(perfil.role);
      }

      await carregarEventosEPresencas(user.id);
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  async function carregarEventosEPresencas(uid: string) {
    setErro('');
    const { data: listaEventos, error: erroEventos } = await supabase
      .from('eventos')
      .select('*')
      .order('data_hora', { ascending: true });

    if (erroEventos) {
      setErro('Erro ao carregar eventos: ' + erroEventos.message);
      return;
    }

    setEventos(listaEventos || []);

    const { data: listaPresencas } = await supabase
      .from('presencas')
      .select('*');

    if (listaPresencas) {
      const mapaMinhas: Record<string, Presenca> = {};
      const mapaContagem: Record<string, number> = {};

      listaPresencas.forEach((p: Presenca) => {
        if (p.atleta_id === uid) {
          mapaMinhas[p.evento_id] = p;
        }
        if (p.status === 'confirmado' || p.status === 'presente') {
          mapaContagem[p.evento_id] = (mapaContagem[p.evento_id] || 0) + 1;
        }
      });

      setMinhasPresencas(mapaMinhas);
      setContagemPresencas(mapaContagem);
    }
  }

  async function registrarPresenca(
    eventoId: string,
    status: 'confirmado' | 'presente' | 'justificado',
    justificativaTexto: string | null = null
  ) {
    if (!userId) return;
    setErro('');

    const { error } = await supabase.from('presencas').upsert(
      {
        evento_id: eventoId,
        atleta_id: userId,
        status,
        justificativa: justificativaTexto,
        registrado_em: new Date().toISOString(),
      },
      { onConflict: 'evento_id,atleta_id' }
    );

    if (error) {
      setErro('Erro ao atualizar presença: ' + error.message);
      return;
    }

    setJustificandoEventoId(null);
    setTextoJustificativa('');
    await carregarEventosEPresencas(userId);
  }

  async function criarEvento(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !isStaff) return;
    setSalvandoEvento(true);
    setErro('');

    const { error } = await supabase.from('eventos').insert({
      titulo,
      tipo,
      competicao: tipo === 'jogo' && competicao ? competicao : null,
      local,
      data_hora: new Date(dataHora).toISOString(),
      descricao: descricao || null,
      criado_por: userId,
    });

    if (error) {
      setErro('Erro ao criar evento: ' + error.message);
    } else {
      setTitulo('');
      setCompeticao('');
      setDescricao('');
      setMostrarFormStaff(false);
      await carregarEventosEPresencas(userId);
    }
    setSalvandoEvento(false);
  }

  function formatarDataHora(iso: string) {
    const data = new Date(iso);
    return data.toLocaleString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function badgeTipo(tipoEvento: string) {
    if (tipoEvento === 'jogo') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
    if (tipoEvento === 'reuniao') return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  }

  function labelTipo(tipoEvento: string) {
    if (tipoEvento === 'jogo') return 'Jogo / Competição';
    if (tipoEvento === 'reuniao') return 'Reunião / Vídeo';
    return 'Treino de Campo';
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando calendário...</div>;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Cabeçalho e Navegação */}
        <header className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Calendário & Presenças</h1>
            <p className="text-xs text-zinc-400">Joaca Rugby • Alto Rendimento PIE</p>
          </div>
          <Link
            href="/"
            className="text-sm bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg transition"
          >
            ← Treinos Extras
          </Link>
        </header>

        {erro && (
          <p className="text-sm text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-3">
            {erro}
          </p>
        )}

        {/* Botão e Formulário exclusivo para Comissão Técnica (Staff) */}
        {isStaff && (
          <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-emerald-400">Gestão da Agenda (Comissão)</h2>
                <p className="text-xs text-zinc-400">Agende treinos na Toca da Coruja ou etapas oficiais</p>
              </div>
              <button
                onClick={() => setMostrarFormStaff(!mostrarFormStaff)}
                className="bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold px-3 py-2 rounded-lg transition"
              >
                {mostrarFormStaff ? 'Fechar' : '+ Novo Evento'}
              </button>
            </div>

            {mostrarFormStaff && (
              <form onSubmit={criarEvento} className="mt-4 pt-4 border-t border-zinc-800 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Título do Evento</label>
                    <input
                      type="text"
                      required
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ex: Treino Tático XV ou Catarinense Sevens"
                      className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
                    <select
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value as any)}
                      className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                    >
                      <option value="treino_campo">Treino de Campo</option>
                      <option value="jogo">Jogo / Competição</option>
                      <option value="reuniao">Reunião / Análise de Vídeo</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Local</label>
                    <input
                      type="text"
                      required
                      value={local}
                      onChange={(e) => setLocal(e.target.value)}
                      placeholder="Toca da Coruja, Praia da Joaquina..."
                      className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Data e Hora</label>
                    <input
                      type="datetime-local"
                      required
                      value={dataHora}
                      onChange={(e) => setDataHora(e.target.value)}
                      className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                    />
                  </div>
                </div>

                {tipo === 'jogo' && (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Competição</label>
                    <input
                      type="text"
                      value={competicao}
                      onChange={(e) => setCompeticao(e.target.value)}
                      placeholder="Ex: Catarinense Sevens, Catarinense XV, Super 12"
                      className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Observações / Material (opcional)</label>
                  <input
                    type="text"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Ex: Levar chuteira de trava, protetor bucal e colete..."
                    className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={salvandoEvento}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg text-sm transition"
                >
                  {salvandoEvento ? 'Publicando...' : 'Publicar no Calendário'}
                </button>
              </form>
            )}
          </section>
        )}

        {/* Lista de Eventos */}
        <section className="space-y-4">
          {eventos.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-center text-sm text-zinc-400">
              Nenhum treino ou jogo cadastrado no calendário ainda.
            </div>
          ) : (
            eventos.map((ev) => {
              const minha = minhasPresencas[ev.id];
              const totalConfirmados = contagemPresencas[ev.id] || 0;

              return (
                <div
                  key={ev.id}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border mb-1.5 ${badgeTipo(
                          ev.tipo
                        )}`}
                      >
                        {labelTipo(ev.tipo)}
                        {ev.competicao ? ` • ${ev.competicao}` : ''}
                      </span>
                      <h3 className="text-base font-semibold text-white">{ev.titulo}</h3>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        📅 {formatarDataHora(ev.data_hora)} • 📍 {ev.local}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs bg-zinc-800 text-zinc-300 px-2.5 py-1 rounded-lg">
                        👥 {totalConfirmados}
                      </span>
                    </div>
                  </div>

                  {ev.descricao && (
                    <p className="text-xs text-zinc-300 bg-zinc-800/50 p-2.5 rounded-lg">
                      {ev.descricao}
                    </p>
                  )}

                  {/* Botões de Confirmação / Check-in do Atleta */}
                  <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => registrarPresenca(ev.id, 'confirmado')}
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                        minha?.status === 'confirmado'
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-emerald-500'
                      }`}
                    >
                      ✓ Vou participar
                    </button>

                    <button
                      onClick={() => registrarPresenca(ev.id, 'presente')}
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                        minha?.status === 'presente'
                          ? 'bg-sky-600 border-sky-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-sky-500'
                      }`}
                    >
                      📍 Check-in no local
                    </button>

                    <button
                      onClick={() => {
                        setJustificandoEventoId(
                          justificandoEventoId === ev.id ? null : ev.id
                        );
                        setTextoJustificativa(minha?.justificativa || '');
                      }}
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                        minha?.status === 'justificado'
                          ? 'bg-amber-600 border-amber-500 text-white'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:border-amber-500'
                      }`}
                    >
                      Justificar ausência
                    </button>
                  </div>

                  {minha?.status === 'justificado' && minha.justificativa && (
                    <p className="text-xs text-amber-300">
                      Motivo registrado: {minha.justificativa}
                    </p>
                  )}

                  {justificandoEventoId === ev.id && (
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={textoJustificativa}
                        onChange={(e) => setTextoJustificativa(e.target.value)}
                        placeholder="Ex: Trabalho, aula na faculdade, fisioterapia..."
                        className="flex-1 rounded-lg bg-zinc-800 border border-zinc-700 px-3 py-1.5 text-xs text-white"
                      />
                      <button
                        onClick={() =>
                          registrarPresenca(ev.id, 'justificado', textoJustificativa)
                        }
                        className="bg-amber-600 hover:bg-amber-500 text-xs font-semibold px-3 py-1.5 rounded-lg"
                      >
                        Salvar
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}