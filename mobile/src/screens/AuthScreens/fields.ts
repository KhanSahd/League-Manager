export type Credentials = { email: string; password: string };
export type Registration = Credentials & { firstName: string; lastName: string; confirm: string };
export type FieldName = keyof Registration;
export type Errors = Partial<Record<FieldName, string>>;

export function validate(values: Pick<Credentials, 'email'> | Credentials | Registration) {
	const errors: Errors = {};
	if ('firstName' in values) {
		if (!values.firstName.trim()) errors.firstName = 'Enter your first name.';
		if (!values.lastName.trim()) errors.lastName = 'Enter your last name.';
	}
	if (!/^[^@\s]+@[^@\s]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
	if ('password' in values && !values.password.trim()) errors.password = 'Enter a password.';
	if ('confirm' in values && values.confirm !== values.password) errors.confirm = 'Passwords do not match.';
	return errors;
}

export function accountBody(values: Credentials | Registration) {
	const credentials = { email: values.email.trim(), password: values.password };
	return 'firstName' in values
		? { firstName: values.firstName.trim(), lastName: values.lastName.trim(), ...credentials }
		: credentials;
}
