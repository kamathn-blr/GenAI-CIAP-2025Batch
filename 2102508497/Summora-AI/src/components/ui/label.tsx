import * as React from "react";

export type LabelProps = React.ComponentProps<"label">;

const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, ...props }, ref) => {
    return (
      <label
        ref={ref}
        className={className}
        {...props}
      />
    );
  }
);

Label.displayName = "Label";

export { Label };
