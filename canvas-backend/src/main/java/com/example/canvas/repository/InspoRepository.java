package com.example.canvas.repository;

import com.example.canvas.model.Inspo;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface InspoRepository extends MongoRepository<Inspo, String> {

    List<Inspo> findAllByOrderByPinnedDescCreatedAtDesc();

    List<Inspo> findByCategoryIgnoreCaseOrderByPinnedDescCreatedAtDesc(String category);

    List<Inspo> findByTitleContainingIgnoreCaseOrNotesContainingIgnoreCaseOrderByPinnedDescCreatedAtDesc(String title, String notes);
}
