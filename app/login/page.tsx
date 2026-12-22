'use client';

import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useRouter } from 'next/navigation';
import { EscudoJoaca } from '../../components/EscudoJoaca';

export default function LoginPage() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nome, setNome] = useState('');
  const [posicao, setPosicao] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro('');

    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nome_completo: nome,
            posicao: posicao,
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
          posicao: posicao || null,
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
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-white p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 shadow-xl">
        <EscudoJoaca className="w-16 h-18 mx-auto mb-2" />
        <h1 className="text-2xl font-bold text-center text-emerald-400">Joaca Rugby Clube</h1>
        <p className="text-sm text-zinc-400 text-center mt-1 mb-6">
          Portal do Atleta & Comissão Técnica — PIE Alto Rendimento
        </p>

        <form onSubmit={handleAuth} className="space-y-4">
          {isSignUp && (
            <>
              <div>
                <label className="block text-sm text-zinc-300 mb-1">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
                  placeholder="Ex: Lherguino Tubarão de Brumadinho"
                />
              </div>
              <div>
                <label className="block text-sm text-zinc-300 mb-1">Posição em campo</label>
                <input
                  type="text"
                  value={posicao}
                  onChange={(e) => setPosicao(e.target.value)}
                  className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
                  placeholder="Ex: Scrum Half, Pilar, Abertura..."
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-sm text-zinc-300 mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
              placeholder="seuemail@exemplo.com"
            />
          </div>

          <div>
            <label className="block text-sm text-zinc-300 mb-1">Senha</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg bg-zinc-800 border border-zinc-700 p-2.5 text-white"
              placeholder="Mínimo 6 caracteres"
            />
          </div>

          {erro && (
            <p className="text-red-400 text-sm bg-red-950/50 border border-red-800 rounded-lg p-2.5">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-lg transition"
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
          className="w-full text-center text-sm text-zinc-400 mt-4 cursor-pointer group"
        >
          {isSignUp ? (
            <>
              Já tem conta?{' '}
              <span className="font-semibold text-emerald-400 underline-offset-4 group-hover:underline group-hover:text-emerald-300 transition">
                Faça login
              </span>
            </>
          ) : (
            <>
              Primeiro acesso?{' '}
              <span className="font-semibold text-emerald-400 underline-offset-4 group-hover:underline group-hover:text-emerald-300 transition">
                Cadastre-se aqui
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}