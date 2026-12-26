import { useState, type FormEvent } from "react";
import type { Tables } from "@/types/database";
import { categories, saveCategory, deleteCategory } from "./api";
import { required, slug } from "./validation";
import {
  useAction,
  useLoad,
  Status,
  LoadState,
  PageTitle,
  Empty,
  ConfirmButton,
} from "./ui";
export default function Categories() {
  const state = useLoad(categories),
    action = useAction(state.reload);
  const [editing, setEditing] = useState<Tables<"categories"> | null>(null);
  const [revision, setRevision] = useState(0);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      await action.run(
        () =>
          saveCategory(
            {
              name: required(f.get("name"), "Category name", 120),
              slug: slug(f.get("slug"), 120),
              active: f.has("active"),
            },
            editing?.id,
          ),
        editing ? "Category updated." : "Category created.",
      )
    ) {
      setEditing(null);
      setRevision((v) => v + 1);
    }
  }
  return (
    <>
      <PageTitle
        title="Categories"
        subtitle="Organize your catalog and control storefront visibility."
      />
      <Status {...action} />
      <div className="split">
        <section className="panel">
          <h2>{editing ? "Edit category" : "New category"}</h2>
          <form key={editing?.id ?? revision} onSubmit={submit}>
            <label>
              Name
              <input
                name="name"
                required
                maxLength={120}
                defaultValue={editing?.name}
              />
            </label>
            <label>
              URL slug
              <input
                name="slug"
                required
                maxLength={120}
                defaultValue={editing?.slug}
                placeholder="summer-essentials"
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing?.active ?? true}
              />
              Active on storefront
            </label>
            <div className="actions">
              <button disabled={action.busy}>
                {editing ? "Save category" : "Create category"}
              </button>
              {editing && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setEditing(null);
                    setRevision((v) => v + 1);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>
        <section className="panel">
          <h2>All categories</h2>
          <LoadState state={state}>
            {!state.data?.length ? (
              <Empty>No categories yet.</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.data.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                          <small>{c.slug}</small>
                        </td>
                        <td>
                          <span className={c.active ? "pill green" : "pill"}>
                            {c.active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          <div className="actions">
                            <button
                              className="secondary"
                              disabled={action.busy}
                              onClick={() => setEditing(c)}
                            >
                              Edit
                            </button>
                            <ConfirmButton
                              disabled={action.busy}
                              confirm="Delete this category? Categories referenced by products cannot be deleted."
                              onConfirm={() => {
                                void action.run(
                                  () => deleteCategory(c.id),
                                  "Category deleted.",
                                );
                              }}
                            >
                              Delete
                            </ConfirmButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </LoadState>
        </section>
      </div>
    </>
  );
}
