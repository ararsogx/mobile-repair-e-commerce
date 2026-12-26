import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';

export function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Card>
        <CardContent className="p-6 sm:p-8 space-y-4">
          <h1 className="text-2xl font-bold">Password Recovery</h1>
          {step === 'request' && (
            <form onSubmit={handleRequest} className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Enter your registered email address to receive a password reset token.
              </p>
              <Input type="email" required placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <Button type="submit" className="w-full">Request Reset Token</Button>
            </form>
          )}
          {step === 'reset' && (
            <form onSubmit={handleReset} className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Paste the reset token sent to your email and choose a new password.
              </p>
              <Input required placeholder="Reset token" value={token} onChange={(e) => setToken(e.target.value)} />
              <Input type="password" required minLength={8} placeholder="New password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <Button type="submit" className="w-full">Reset Password</Button>
            </form>
          )}
          {step === 'done' && (
            <div className="space-y-3 text-sm">
              <p className="text-emerald-700 font-medium">Password reset successfully.</p>
              <Link to="/login"><Button className="w-full">Sign In</Button></Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
