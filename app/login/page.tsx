'use client';

import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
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

export default function LoginPage() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [posicoesSelecionadas, setPosicoesSelecionadas] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');

  function alternarPosicao(pos: string) {
    setPosicoesSelecionadas((prev) =>
      prev.includes(pos) ? prev.filter((item) => item !== pos) : [...prev, pos]
    );
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro('');

    if (isSignUp) {
      const posicaoFormatada = posicoesSelecionadas.join(', ');

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nome_completo: nome,
            posicao: posicaoFormatada || null,
          },
        },
      });

      if (error) {
        setErro(error.message);
      } else if (data.user) {
        // Garantia extra caso o perfil ainda não tenha sido lido
        await supabase.from('profiles').upsert({
          id: data.user.id,
          nome_completo: nome,
          email,
          posicao: posicaoFormatada || null,
          role: 'atleta',
          status_saude: 'disponivel',
        });
        router.push('/');
        router.refresh();
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setErro('E-mail ou senha inválidos.');
      } else {
        router.push('/');
        router.refresh();
      }
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-[#ECEFF3] text-[#0A253A] flex flex-col">
      {/* CABEÇALHO SUPERIOR ESCURO DO CLUBE */}
      <header className="bg-[#061F33] text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <EscudoJoaca className="w-8 h-9 shrink-0" />
            <div>
              <p className="text-sm font-extrabold tracking-wide leading-none uppercase">
                JOACA RUGBY CLUBE
              </p>
              <p className="text-[11px] text-[#93CEEB] mt-0.5">
                Florianópolis • SC
              </p>
            </div>
          </div>

          <span className="text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#0B5A86]/40 text-[#93CEEB] border border-[#93CEEB]/30 font-semibold">
            App do Jogador & Staff
          </span>
        </div>
      </header>

      {/* CARD CENTRAL DE LOGIN / CADASTRO */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm">
          <EscudoJoaca className="w-16 h-18 mx-auto mb-3" />
          <h1 className="text-2xl font-extrabold text-center text-[#0A253A]">
            Joaca Rugby Clube
          </h1>
          <p className="text-xs text-slate-500 text-center mt-1 mb-6">
            Portal do Atleta & Comissão Técnica
          </p>

          <form onSubmit={handleAuth} className="space-y-4">
            {isSignUp && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] focus:outline-none focus:border-[#061F33]"
                    placeholder="Ex: Lherguino Tubarão"
                  />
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

                  <div className="grid grid-cols-2 gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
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
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                E-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] focus:outline-none focus:border-[#061F33]"
                placeholder="seuemail@exemplo.com"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Senha
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-50 border border-slate-300 p-2.5 text-sm text-[#0A253A] focus:outline-none focus:border-[#061F33]"
                placeholder="Mínimo 6 caracteres"
              />
            </div>

            {erro && (
              <p className="text-red-700 text-xs font-medium bg-red-100 border border-red-300 rounded-xl p-3">
                {erro}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#F59E0B] hover:bg-[#D97706] active:scale-[0.99] text-[#0A253A] font-extrabold text-sm py-3 rounded-xl shadow-sm transition cursor-pointer"
            >
              {loading ? 'Aguarde...' : isSignUp ? 'Criar Conta de Atleta' : 'Entrar'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setErro('');
            }}
            className="w-full text-center text-xs text-slate-500 mt-5 cursor-pointer group"
          >
            {isSignUp ? (
              <>
                Já tem conta?{' '}
                <span className="font-extrabold text-[#0E6BA8] underline-offset-4 group-hover:underline transition">
                  Faça login
                </span>
              </>
            ) : (
              <>
                Primeiro acesso?{' '}
                <span className="font-extrabold text-[#0E6BA8] underline-offset-4 group-hover:underline transition">
                  Cadastre-se aqui
                </span>
              </>
            )}
          </button>
        </div>
      </main>
    </div>
  );
}