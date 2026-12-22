# Reviewing an academic achievement

Only a trusted database reviewer can approve a claim. Obtain authorized access to the document, check its issuer and the tutor's identity, subject and grade, and record the object UUID, storage version and exact certificate JSON reviewed. Never copy a signed link into the record. Use SQL parameters in a trusted database session. No reviewer access is granted to browser roles.

```sql
-- $1 tutor user UUID, $2 storage UUID, $3 version, $4 reviewed claim JSON, $5 reviewer identifier
insert into private.academic_reviews (tutor_id,object_id,object_version,claim,reviewer)
select t.user_id,o.id,o.version,c.doc,$5
from public.tutor_profiles t
cross join lateral jsonb_array_elements(t.certificates) c(doc)
join storage.objects o on 'private:'||o.name=c.doc->>'fileUrl'
where t.user_id=$1 and o.bucket_id='tutor-certificates'
  and split_part(o.name,'/',1)=t.user_id::text
  and o.id=$2 and o.version=$3 and c.doc=$4::jsonb;
```

Check that exactly one row was inserted. A changed claim or file version stops matching. To revoke approval, delete the matching row by tutor_id and object_id in the private table. Re-review before replacing a revoked approval. Document viewing remains subject to existing certificate permissions.
