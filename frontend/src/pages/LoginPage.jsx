    if (!form.password) e.password = 'Password is required';
    if (form.password !== form.confirm) e.confirm = 'The passwords do not match';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    setFormError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      const { data } = await authApi.signup({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        ...(form.department ? { department: form.department } : {}),
      });
      applySession(data);
      onDone();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (!Object.keys(fields).length) setFormError(MESSAGES[err.code] ?? err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="panel-signup" role="tabpanel" aria-labelledby="tab-signup">
      {!cfg && <LoadingState label="Loading sign-up…" />}
      {cfg && !cfg.enabled && (
        <Notice type="error">{cfg.failed ? MESSAGES.NETWORK_ERROR : 'Sign-up is not open. Ask the college office for an account.'}</Notice>
      )}
      {cfg?.enabled && (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <p className="text-sm text-slate-600">
            Students only. Use your college email{domains.length ? ` (${domains.map((d) => `@${d}`).join(', ')})` : ''}. Admin and staff accounts are created by the Super Admin.
          </p>
          <Notice type="error">{formError}</Notice>

          <Field label="Full name" htmlFor="su-name" error={errors.name}>
            <TextInput id="su-name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} maxLength={100} />
          </Field>
          <Field label="College email" htmlFor="su-email" error={errors.email}>
            <TextInput
              id="su-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              value={form.email}
              onChange={set('email')}
              error={errors.email}
              placeholder={domains[0] ? `rollnumber@${domains[0]}` : 'you@college.edu'}
            />
          </Field>
          {cfg.departments?.length > 0 && (
            <Field label="Department (optional)" htmlFor="su-dept" error={errors.department}>
              <SelectInput id="su-dept" value={form.department} onChange={set('department')} error={errors.department}>
                <option value="">Choose your department</option>
                {cfg.departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
          )}
          <Field
            label="Password"
            htmlFor="su-password"
            error={errors.password}
            hint="At least 10 characters, with letters and at least one number. Do not use your name or email."
          >
            <PasswordInput id="su-password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          </Field>
          <Field label="Confirm password" htmlFor="su-confirm" error={errors.confirm}>
            <PasswordInput id="su-confirm" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
          </Field>

          <Button type="submit" loading={submitting} className="w-full">
            {!submitting && <UserPlus className="h-4 w-4" aria-hidden />} Create student account
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        Already have an account?{' '}
        <button type="button" onClick={onSwitch} className="font-semibold text-navy-700 hover:underline">
          Sign in
        </button>
      </p>
    </div>
  );
}
