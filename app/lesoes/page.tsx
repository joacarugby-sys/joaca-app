'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type Lesao = {
  id: string;
  data_ocorrencia: string;
  regiao_corpo: string;
  tipo_dor: string | null;
  gravidade: number;
  status: 'aberta' | 'em_tratamento' | 'liberado';
  descricao_atleta: string | null;
  parecer_fisio: string | null;
  previsao_retorno: string | null;
};

export default function LesoesPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [lesoes, setLesoes] = useState<Lesao[]>([]);
  const [carregando, setCarregando] = useState(true);

  // Campos do formulário
  const [dataOcorrencia, setDataOcorrencia] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [regiaoCorpo, setRegiaoCorpo] = useState('');
  const [tipoDor, setTipoDor] = useState('Muscular');
  const [gravidade, setGravidade] = useState('3');
  const [descricaoAtleta, setDescricaoAtleta] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  useEffect(() => {
    async function inicializar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);
      await carregarMinhasLesoes(user.id);
      setCarregando(false);
    }
    inicializar();
  }, [router]);

  async function carregarMinhasLesoes(uid: string) {
    const { data, error } = await supabase
      .from('lesoes')
      .select('*')
      .eq('atleta_id', uid)
      .order('data_ocorrencia', { ascending: false });

    if (error) {
      setErro('Erro ao carregar histórico clínico: ' + error.message);
    } else if (data) {
      setLesoes(data);
    }
  }

  async function reportarLesao(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSalvando(true);
    setErro('');
    setSucesso('');

    const { error } = await supabase.from('lesoes').insert({
      atleta_id: userId,
      data_ocorrencia: dataOcorrencia,
      regiao_corpo: regiaoCorpo,
      tipo_dor: tipoDor,
      gravidade: Number(gravidade),
      descricao_atleta: descricaoAtleta || null,
      status: 'aberta',
    });

    if (error) {
      setErro('Erro ao enviar reporte: ' + error.message);
    } else {
      setRegiaoCorpo('');
      setDescricaoAtleta('');
      setSucesso('Reporte enviado com sigilo ao Fisioterapeuta e à Comissão Técnica.');
      await carregarMinhasLesoes(userId);
    }
    setSalvando(false);
  }

  function badgeStatus(status: string) {
    if (status === 'liberado') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    if (status === 'em_tratamento') return 'bg-red-500/20 text-red-300 border-red-500/40';
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }

  if (carregando) {
    return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando...</div>;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-amber-400">Saúde & Reporte de Lesões</h1>
            <p className="text-xs text-zinc-400">
              Acesso restrito ao atleta e ao Departamento Médico (LGPD)
            </p>
          </div>
          <Link
            href="/"
            className="text-sm bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 rounded-lg transition"
          >
            ← Início
          </Link>
        </header>

        {/* Formulário de Reporte */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="text-lg font-semibold mb-1">Reportar Dor ou Lesão</h2>
          <p className="text-xs text-zinc-400 mb-4">
            Informe qualquer desconforto após treinos ou jogos para avaliação preventiva da fisioterapia.
          </p>

          <form onSubmit={reportarLesao} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Região do Corpo</label>
                <input
                  type="text"
                  required
                  value={regiaoCorpo}
                  onChange={(e) => setRegiaoCorpo(e.target.value)}
                  placeholder="Ex: Posterior coxa direita, Ombro esquerdo..."
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Data da Ocorrência</label>
                <input
                  type="date"
                  required
                  value={dataOcorrencia}
                  onChange={(e) => setDataOcorrencia(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tipo de Dor / Queixa</label>
                <select
                  value={tipoDor}
                  onChange={(e) => setTipoDor(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                >
                  <option value="Muscular">Muscular (distensão, contratura)</option>
                  <option value="Articular">Articular (tornozelo, joelho, ombro)</option>
                  <option value="Impacto / Tackle">Impacto / Tackle / Contusão</option>
                  <option value="Sobrecarga / Fadiga">Sobrecarga / Fadiga</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Nível de Dor / Gravidade (1 = Leve, 5 = Incapacitante)
                </label>
                <select
                  value={gravidade}
                  onChange={(e) => setGravidade(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
                >
                  <option value="1">1 — Desconforto muito leve (treina normal)</option>
                  <option value="2">2 — Dor leve (incômodo após aquecer)</option>
                  <option value="3">3 — Dor moderada (limita alguns movimentos)</option>
                  <option value="4">4 — Dor forte (impede treino com contato)</option>
                  <option value="5">5 — Dor intensa / Incapacitante</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Como aconteceu / Detalhes (opcional)
              </label>
              <textarea
                rows={3}
                value={descricaoAtleta}
                onChange={(e) => setDescricaoAtleta(e.target.value)}
                placeholder="Ex: Senti fisgada durante arranque no treino de quinta-feira..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-sm text-white"
              />
            </div>

            {erro && (
              <p className="text-sm text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-3">
                {erro}
              </p>
            )}
            {sucesso && (
              <p className="text-sm text-emerald-300 bg-emerald-950/50 border border-emerald-800 rounded-lg p-3">
                {sucesso}
              </p>
            )}

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-amber-600 hover:bg-amber-500 text-white font-semibold py-2.5 rounded-lg transition"
            >
              {salvando ? 'Enviando...' : 'Enviar para Fisioterapia'}
            </button>
          </form>
        </section>

        {/* Histórico e Retorno da Fisioterapia */}
        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-lg font-semibold">Meus Reportes & Parecer Clínico</h2>
          {lesoes.length === 0 ? (
            <p className="text-sm text-zinc-400">Nenhuma ocorrência registrada no seu histórico.</p>
          ) : (
            <div className="space-y-3">
              {lesoes.map((l) => (
                <div
                  key={l.id}
                  className="bg-zinc-800/60 border border-zinc-700/60 rounded-xl p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-white">{l.regiao_corpo}</h3>
                      <p className="text-xs text-zinc-400">
                        {l.data_ocorrencia} • {l.tipo_dor} • Dor {l.gravidade}/5
                      </p>
                    </div>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full border capitalize ${badgeStatus(
                        l.status
                      )}`}
                    >
                      {l.status.replace('_', ' ')}
                    </span>
                  </div>

                  {l.descricao_atleta && (
                    <p className="text-xs text-zinc-300">{l.descricao_atleta}</p>
                  )}

                  {l.parecer_fisio && (
                    <div className="text-xs text-sky-200 bg-sky-950/50 border border-sky-800/50 p-3 rounded-lg">
                      <strong>Retorno da Fisioterapia:</strong> {l.parecer_fisio}
                      {l.previsao_retorno && (
                        <span className="block mt-1 text-sky-400">
                          Previsão de retorno: {l.previsao_retorno}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}