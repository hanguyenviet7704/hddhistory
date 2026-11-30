import React, { useEffect, useState } from "react";
import { Autocomplete, TextField } from "@mui/material";

import { keypointService } from "../../services/keypointService";

export interface KeypointOption {
  _id: string;
  title?: Record<string, string | undefined>;
}

const labelOf = (k: KeypointOption) => k.title?.vi || k.title?.en || k._id;

interface Props {
  value: KeypointOption | null;
  onChange: (value: KeypointOption | null) => void;
  label?: string;
  disabled?: boolean;
  helperText?: string;
}

/** Chọn keypoint bằng tìm theo tiêu đề (cùng API danh sách keypoint của admin). */
const KeypointPicker: React.FC<Props> = ({
  value,
  onChange,
  label = "Keypoint",
  disabled,
  helperText,
}) => {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<KeypointOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await keypointService.getList({ page: 1, take: 20, search: query });
        if (active) setOptions(res.data?.items ?? []);
      } catch {
        if (active) setOptions([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <Autocomplete
      size="small"
      value={value}
      options={value && !options.some((o) => o._id === value._id) ? [value, ...options] : options}
      loading={loading}
      disabled={disabled}
      filterOptions={(x) => x}
      getOptionLabel={labelOf}
      isOptionEqualToValue={(a, b) => a._id === b._id}
      onInputChange={(_, text, reason) => reason === "input" && setQuery(text)}
      onChange={(_, next) => onChange(next)}
      renderInput={(params) => (
        <TextField {...params} label={label} helperText={helperText} />
      )}
    />
  );
};

export default KeypointPicker;
