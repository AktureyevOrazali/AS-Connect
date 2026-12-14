import { useId, type InputHTMLAttributes } from 'react';

// Bencho Label input pattern; the label remains visible after typing.
export function LabelInput({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return <div className="bencho-label-input"><input {...props} id={props.id || id} placeholder=" " /><label htmlFor={props.id || id}>{label}</label></div>;
}
