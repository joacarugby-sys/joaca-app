'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { EscudoJoaca } from '../../components/EscudoJoaca';

const POSICOES_RUGBY = [
  'Pilar',
  'Hooker',
  'Segunda Linha',
  'Asa',
  'Oitavo',
  'Scrum Half',
  'Abertura',
  'Centro',
  'Ponta',
  'Fullback',
];

export default function MeuPerfilPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [alunoId, setAlunoId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvandoDados, setSalvandoDados] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  // Dados Pessoais & Viagem (Autoatendimento)
  const [nome, setNome] = useState('');
  const [posicoesSelecionadas, setPosicoesSelecionadas] = useState<string[]>([]);
  const [dataNascimento, setDataNascimento] = useState('');
  const [cpf, setCpf] = useState('');
  const [rg, setRg] = useState('');
  const [telefoneEmergencia, setTelefoneEmergencia] = useState('');
  const [pesoKg, setPesoKg] = useState('');

  function alternarPosicao(pos: string) {
    setPosicoesSelecionadas((prev) =>
      prev.includes(pos) ? prev.filter((item) => item !== pos) : [...prev, pos]
    );
  }

  function parsearPosicoes(textoPosicao: string | null | undefined): string[] {
    if (!textoPosicao) return [];
    return textoPosicao
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  useEffect(() => {
    async function carregar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      setUserId(user.id);

      const [resPerfil, resAluno] = await Promise.all([
        supabase
          .from('profiles')
          .select('nome_completo, posicao')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('alunos_clube')
          .select(
            'id, nome_completo, posicao, data_nascimento, cpf, rg, telefone_emergencia, peso_kg'
          )
          .eq('profile_id', user.id)
          .maybeSingle(),
      ]);

      const p = resPerfil.data;
      const a = resAluno.data;

      if (a) {
        setAlunoId(a.id);
        setNome(a.nome_completo || p?.nome_completo || '');
        setPosicoesSelecionadas(parsearPosicoes(a.posicao || p?.posicao));
        setDataNascimento(a.data_nascimento ? a.data_nascimento.slice(0, 10) : '');
        setCpf(a.cpf || '');
        setRg(a.rg || '');
        setTelefoneEmergencia(a.telefone_emergencia || '');
        setPesoKg(a.peso_kg ? String(a.peso_kg) : '');
      } else if (p) {
        setNome(p.nome_completo || '');
        setPosicoesSelecionadas(parsearPosicoes(p.posicao));
      }

      setCarregando(false);
    }
    carregar();
  }, [router]);

  async function salvarDadosPessoais(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;

    setSalvandoDados(true);
    setErro('');

    const posicaoFormatada = posicoesSelecionadas.join(', ') || null;

    // Atualiza tabela profiles
    await supabase
      .from('profiles')
      .update({
        nome_completo: nome.trim(),
        posicao: posicaoFormatada,
      })
      .eq('id', userId);

    // Atualiza (ou cria vínculo) em alunos_clube para aparecer na Lista de Passageiros
    const payloadAluno = {
      nome_completo: nome.trim(),
      posicao: posicaoFormatada,
      data_nascimento: dataNascimento || null,
      cpf: cpf.trim() || null,
      rg: rg.trim() || null,
      telefone_emergencia: telefoneEmergencia.trim() || null,
      peso_kg: pesoKg ? Number(pesoKg.replace(',', '.')) : null,
    };

    if (alunoId) {
      const { error } = await supabase
        .from('alunos_clube')
        .update(payloadAluno)
        .eq('id', alunoId);

      if (error) {
        setErro('Erro ao salvar dados cadastrais: ' + error.message);
        setSalvandoDados(false);
        return;
      }
    } else {
      const { data: novoAluno, error } = await supabase
        .from('alunos_clube')
        .insert({
          ...payloadAluno,
          profile_id: userId,
          ativo: true,
        })
        .select('id')
        .single();

      if (error) {
        setErro('Erro ao vincular ficha cadastral: ' + error.message);
        setSalvandoDados(false);
        return;
      }
      if (novoAluno) setAlunoId(novoAluno.id);
    }

    setSalvandoDados(false);
    setAviso('Seus dados pessoais e documentos para viagem foram atualizados!');
    setTimeout(() => setAviso(''), 4000);
  }

  if (carregando) {
    return (
      <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] p-6">
        Carregando seus dados...
      </div>
    );
  }

  const cadastroCompleto = Boolean(dataNascimento && cpf && rg && telefoneEmergencia);
  const resumoPosicoes = posicoesSelecionadas.join(', ');

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] pb-24">
      {/* CABEÇALHO SUPERIOR ESCURO DO CLUBE */}
      <header className="bg-[#061F33] text-white px-4 py-3.5 shadow-sm sticky top-0 z-30">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5">
            <EscudoJoaca className="w-8 h-9 shrink-0" />
            <div>
              <p className="text-sm font-extrabold tracking-wide leading-none uppercase">
                JOACA RUGBY CLUBE
              </p>
              <p className="text-[11px] text-[#93CEEB] mt-0.5">
                Florianópolis • SC
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/prs"
              className="text-xs bg-[#F59E0B] hover:bg-[#D97706] text-[#0A253A] font-extrabold px-3 py-1.5 rounded-xl transition"
            >
              🏋️ Meus PRs
            </Link>
            <Link
              href="/"
              className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-xl transition"
            >
              ← Início
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0A253A]">
            🪪 Meus Dados Pessoais & Documentos
          </h1>
          <p className="text-xs text-slate-500">
            {nome} {resumoPosicoes ? `• ${resumoPosicoes}` : ''} • Ficha Cadastral e Lista de Viagem
          </p>
        </div>

        {erro && (
          <p className="text-xs text-red-700 bg-red-100 border border-red-300 rounded-xl p-3 font-medium">
            {erro}
          </p>
        )}
        {aviso && (
          <p className="text-xs text-emerald-800 bg-emerald-100 border border-emerald-300 rounded-xl p-3 font-medium">
            {aviso}
          </p>
        )}

        {/* SEÇÃO EXCLUSIVA: AUTOATENDIMENTO DE DADOS PESSOAIS & VIAGEM (ANTT / EMERGÊNCIA) */}
        <section className="bg-white border border-slate-200/70 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#0A253A]">
                📋 Ficha Cadastral & Lista de Viagem (ANTT)
              </h2>
              <p className="text-xs text-slate-500">
                Mantenha seus documentos atualizados para embarque nos jogos fora e contato de emergência
              </p>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                cadastroCompleto
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-amber-100 text-amber-800 border border-amber-300'
              }`}
            >
              {cadastroCompleto ? '✓ Ficha Completa' : '⚠ Faltam documentos'}
            </span>
          </div>

          <form onSubmit={salvarDadosPessoais} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nome Completo (igual ao documento)
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Data de Nascimento
                </label>
                <input
                  type="date"
                  value={dataNascimento}
                  onChange={(e) => setDataNascimento(e.target.value)}
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">CPF</label>
                <input
                  type="text"
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  placeholder="000.000.000-00"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">RG</label>
                <input
                  type="text"
                  value={rg}
                  onChange={(e) => setRg(e.target.value)}
                  placeholder="Número do RG"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Telefone Emergência
                </label>
                <input
                  type="text"
                  value={telefoneEmergencia}
                  onChange={(e) => setTelefoneEmergencia(e.target.value)}
                  placeholder="(48) 99999-9999"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Peso Atual (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={pesoKg}
                  onChange={(e) => setPesoKg(e.target.value)}
                  placeholder="Ex: 84.5"
                  className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-xs text-[#0A253A]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Posição em campo
                </label>
                {posicoesSelecionadas.length > 0 && (
                  <span className="text-[11px] font-bold text-[#0E6BA8]">
                    {posicoesSelecionadas.length} selecionada(s)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                {POSICOES_RUGBY.map((pos) => {
                  const selecionada = posicoesSelecionadas.includes(pos);
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => alternarPosicao(pos)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        selecionada
                          ? 'bg-[#061F33] border-[#061F33] text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span>{pos}</span>
                      {selecionada && (
                        <span className="text-[#F59E0B] text-xs leading-none">✓</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={salvandoDados}
              className="w-full sm:w-auto bg-[#061F33] hover:bg-[#0B3554] text-white font-bold px-5 py-2.5 rounded-xl text-xs transition"
            >
              {salvandoDados ? 'Salvando dados...' : '✓ Salvar Meus Dados Pessoais'}
            </button>
          </form>
        </section>
      </main>

      {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA */}
      <nav className="fixed bottom-0 inset-x-0 bg-[#061F33] text-white border-t border-white/10 z-40">
        <div className="max-w-2xl mx-auto grid grid-cols-5 py-2 text-center">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🏠</span>
            <span className="text-[10px] font-medium">Início</span>
          </Link>

          <Link
            href="/calendario"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">📅</span>
            <span className="text-[10px] font-medium">Calendário</span>
          </Link>

          <Link
            href="/ranking"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">📊</span>
            <span className="text-[10px] font-medium">Ranking</span>
          </Link>

          <Link
            href="/prs"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🏋️</span>
            <span className="text-[10px] font-medium">PRs</span>
          </Link>

          <Link
            href="/lesoes"
            className="flex flex-col items-center justify-center gap-0.5 text-[#93CEEB] hover:text-white transition"
          >
            <span className="text-base leading-none">🩹</span>
            <span className="text-[10px] font-medium">Lesões</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}