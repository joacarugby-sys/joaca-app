'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function HomePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [isStaff, setIsStaff] = useState(false);
  const [modalidade, setModalidade] = useState('academia');
  const [duracao, setDuracao] = useState('60');
  const [pse, setPse] = useState('7');
  const [observacoes, setObservacoes] = useState('');
  const [treinos, setTreinos] = useState<any[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [mensagemErro, setMensagemErro] = useState('');

  useEffect(() => {
    async function carregarDados() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const { data: perfil } = await supabase
        .from('profiles')
        .select('nome_completo, role')
        .eq('id', user.id)
        .maybeSingle();

      if (perfil) {
        setNome(perfil.nome_completo);
        if (['treinador', 'fisioterapeuta', 'admin'].includes(perfil.role)) {
          setIsStaff(true);
        }
      } else {
        const nomeMetadado =
          user.user_metadata?.nome_completo || user.email?.split('@')[0] || 'Atleta';
        await supabase.from('profiles').upsert({
          id: user.id,
          nome_completo: nomeMetadado,
          email: user.email || '',
          posicao: user.user_metadata?.posicao || null,
          role: 'atleta',
          status_saude: 'disponivel',
        });
        setNome(nomeMetadado);
      }

      buscarTreinos(user.id);
    }
    carregarDados();
  }, [router]);

  async function buscarTreinos(uid: string) {
    const { data, error } = await supabase
      .from('treinos_extras')
      .select('*')
      .eq('atleta_id', uid)
      .order('criado_em', { ascending: false })
      .limit(10);

    if (error) {
      setMensagemErro('Erro ao carregar treinos: ' + error.message);
    } else if (data) {
      setTreinos(data);
    }
  }

  async function salvarTreino(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSalvando(true);
    setMensagemErro('');

    const { error } = await supabase.from('treinos_extras').insert({
      atleta_id: userId,
      modalidade,
      duracao_minutos: Number(duracao),
      pse: Number(pse),
      observacoes,
    });

    if (error) {
      setMensagemErro('Erro ao salvar treino: ' + error.message);
    } else {
      setObservacoes('');
      await buscarTreinos(userId);
    }
    setSalvando(false);
  }

  async function sair() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  if (!userId) return <div className="min-h-screen bg-zinc-950 text-white p-6">Carregando...</div>;

  return (
    <div className="min-h-screen bg-zinc-950 text-white p-4 md:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-emerald-400">Olá, {nome || 'Atleta'}</h1>
            <p className="text-xs text-zinc-400">Joaca Rugby • Alto Rendimento PIE</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/calendario"
              className="text-xs sm:text-sm bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-600/30 px-3 py-1.5 rounded-lg font-medium transition"
            >
              📅 Calendário
            </Link>

            <Link
              href="/lesoes"
              className="text-xs sm:text-sm bg-amber-600/20 text-amber-300 border border-amber-500/40 hover:bg-amber-600/30 px-3 py-1.5 rounded-lg font-medium transition"
            >
              🩹 Lesões
            </Link>

            {isStaff && (
              <>
                <Link
                  href="/turmas"
                  className="text-xs sm:text-sm bg-purple-600/20 text-purple-300 border border-purple-500/40 hover:bg-purple-600/30 px-3 py-1.5 rounded-lg font-medium transition"
                >
                  📋 Turmas
                </Link>
                <Link
                  href="/painel"
                  className="text-xs sm:text-sm bg-sky-600/20 text-sky-300 border border-sky-500/40 hover:bg-sky-600/30 px-3 py-1.5 rounded-lg font-medium transition"
                >
                  🩺 Painel Técnico
                </Link>
                <Link
                  href="/relatorios"
                  className="text-xs sm:text-sm bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/30 px-3 py-1.5 rounded-lg font-medium transition"
                >
                  📊 Relatórios
                </Link>
                <Link
                  href="/escalacao"
                  className="text-xs sm:text-sm bg-amber-600 font-semibold px-3 py-1.5 rounded-lg transition"
                >
                  🏉 Escalação
                </Link>
              </>
            )}

            <button
              onClick={sair}
              className="text-xs sm:text-sm text-zinc-400 hover:text-red-400 ml-1"
            >
              Sair
            </button>
          </div>
        </header>

        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="text-lg font-semibold mb-4">Registrar Treino Extra / Academia</h2>
          <form onSubmit={salvarTreino} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Atividade</label>
                <select
                  value={modalidade}
                  onChange={(e) => setModalidade(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
                >
                  <option value="academia">Academia / Musculação</option>
                  <option value="corrida">Corrida / Condicionamento</option>
                  <option value="mobilidade">Mobilidade / Prevenção</option>
                  <option value="natacao">Natação</option>
                  <option value="outro">Outro</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Duração (minutos)</label>
                <input
                  type="number"
                  min={5}
                  max={300}
                  required
                  value={duracao}
                  onChange={(e) => setDuracao(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Esforço / PSE (1 a 10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={pse}
                  onChange={(e) => setPse(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Observações (opcional)</label>
              <input
                type="text"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Treino de força inferiores, 5km na Beira-Mar..."
                className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
              />
            </div>

            {mensagemErro && (
              <p className="text-sm text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-3">
                {mensagemErro}
              </p>
            )}

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-emerald-600 hover:bg-emerald-500 font-semibold py-2.5 rounded-lg transition"
            >
              {salvando ? 'Salvando...' : 'Salvar Treino'}
            </button>
          </form>
        </section>

        <section className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <h2 className="text-lg font-semibold mb-3">Meus Últimos Treinos</h2>
          {treinos.length === 0 ? (
            <p className="text-sm text-zinc-400">Nenhum treino registrado ainda.</p>
          ) : (
            <ul className="space-y-2">
              {treinos.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between bg-zinc-800/60 p-3 rounded-lg text-sm"
                >
                  <div>
                    <span className="font-medium capitalize text-emerald-400">{t.modalidade}</span>
                    <span className="text-zinc-400 ml-2">({t.data_treino})</span>
                    {t.observacoes && <p className="text-xs text-zinc-400 mt-0.5">{t.observacoes}</p>}
                  </div>
                  <div className="text-right">
                    <span className="font-semibold">{t.duracao_minutos} min</span>
                    <p className="text-xs text-zinc-400">PSE {t.pse} • Carga {t.carga_interna}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}