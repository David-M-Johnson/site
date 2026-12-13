type DaividLabelProps = {
  className?: string;
};

export function DaividLabel({ className = "" }: DaividLabelProps) {
  return (
    <span className={className}>
      D<span className="font-extrabold">A</span>V<span className="font-extrabold">I</span>D
    </span>
  );
}
